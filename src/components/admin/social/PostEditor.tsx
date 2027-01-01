"use client";

import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import {
  allowedActions,
  PLATFORM_LABELS,
  PLATFORMS,
  STATUS_LABELS,
  type PostAction,
  type PostEdit,
  type SocialPost,
} from "@/lib/socialPosts";
import { checkRedFlags, type SocialPlatform } from "@/lib/socialRedFlags";
import { israelLocalInput, israelLocalToIso } from "./calendarMath";
import { CardPreview } from "./CardPreview";
import { IndexPicker } from "./IndexPicker";
import { NewPostSteps } from "./NewPostSteps";
import { SessionPicker } from "./SessionPicker";
import { HeadlineEditor } from "./HeadlineEditor";
import type { QuoteCheck } from "@/lib/socialRedFlags";
import {
  SOCIAL_POST_CATEGORIES,
  socialPostTypeLabel,
  type SocialPostCategory,
  type SocialPostType,
} from "@/content/socialPostTypes";

const ACTION_LABELS: Record<PostAction, string> = {
  save: "שמירה",
  schedule: "אישור ותזמון",
  unschedule: "ביטול תזמון",
  reject: "דחייה",
  restore: "החזרה לטיוטות",
  mark_published: "סימון כפורסם",
};

type Props = {
  /** null = a new manual post. */
  post: SocialPost | null;
  /** Initial time for a new post (Israel wall clock 'YYYY-MM-DDTHH:mm'). */
  initialWhen?: string;
  busy: boolean;
  error: string | null;
  onClose: () => void;
  onAction: (action: PostAction, edit: PostEdit) => void;
  onCreate: (input: {
    title: string;
    body: string;
    platform: SocialPlatform;
    scheduled_at: string | null;
  }) => void;
  /** New post from an index: a draft with the drafter's text and card. */
  onCreateFromIndex?: (indexId: number, type: string, officeId: number) => void;
  /** New post from a committee session (committee summary type). */
  onCreateFromSession?: (sessionId: number) => void;
  /** Draws the stored card and saves it as the post's image. */
  onMakeImage?: () => void;
  imageBusy?: boolean;
  /** A committee draft's image headline: saved, checked again, and the image redrawn. */
  onHeadline?: (headline: string) => void;
};

/** A new free post's internal title: the first line of its text, cut at a word. */
function titleFromBody(body: string): string {
  const line = body.trim().split("\n")[0]!.trim();
  if (line.length <= 60) return line || "פוסט חופשי";
  return `${line.slice(0, 60).replace(/\s+\S*$/, "")}…`;
}

/** Side panel: image, text with live Red Flags check, time, and the status buttons. */
export function PostEditor({
  post,
  initialWhen = "",
  busy,
  error,
  onClose,
  onAction,
  onCreate,
  onCreateFromIndex,
  onCreateFromSession,
  onMakeImage,
  onHeadline,
  imageBusy = false,
}: Props) {
  // New post: a category, then a type in it (free text uses the form below).
  const firstCategory = onCreateFromIndex
    ? SOCIAL_POST_CATEGORIES[0]!
    : SOCIAL_POST_CATEGORIES.find((c) => c.free)!;
  const [category, setCategory] = useState<SocialPostCategory>(firstCategory);
  const [postType, setPostType] = useState<SocialPostType | null>(
    firstCategory.types.find((t) => t.available) ?? null,
  );
  const [body, setBody] = useState(post?.body ?? "");
  const [platform, setPlatform] = useState<SocialPlatform>(
    post?.platform ?? "x",
  );
  const [when, setWhen] = useState(
    post ? israelLocalInput(post.scheduled_at) : initialWhen,
  );
  const [notes, setNotes] = useState(post?.notes ?? "");
  const [postUrl, setPostUrl] = useState("");
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      // Escape closes the big image first, then the panel.
      if (expanded) setExpanded(false);
      else onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, expanded]);

  const savedImage = post?.image_urls?.[0] ?? null;
  // A committee draft's AI text and checks (image headline, quote check).
  const aiFacts = (post?.facts as { ai?: { headline?: string; quotes?: QuoteCheck[] } } | null | undefined)?.ai;
  // A draft with a card to draw its image from (chart, eras or committee card).
  const hasCard = ["chart", "eras", "era_ends", "committee"].includes(String(post?.visual?.template ?? ""));
  const canExpand = Boolean(
    savedImage || hasCard,
  );

  const flags = useMemo(
    () => checkRedFlags(body, { platform, facts: post?.facts ?? undefined }),
    [body, platform, post?.facts],
  );
  const actions = post ? allowedActions(post.status) : [];
  const frozen = post !== null && actions.length === 0;
  const readOnly = frozen || post?.status === "rejected";

  // The internal title is not edited here: saving keeps it, a new post takes it from its text.
  const edit = (): PostEdit => ({
    body,
    platform,
    scheduled_at: when ? israelLocalToIso(when) : null,
    notes: notes || null,
  });

  return (
    <>
      <div className="adm-scrim" onClick={onClose} aria-hidden="true" />
      <aside
        className="adm-panel sc-editor"
        role="dialog"
        aria-modal="true"
        aria-labelledby="sc-editor-h"
      >
        <div className="adm-panel__in">
          <div className="adm-panel__top">
            <div>
              <small>
                {post
                  ? `${STATUS_LABELS[post.status]} · ${post.created_by === "auto" ? "נוצר אוטומטית" : "ידני"} · ${socialPostTypeLabel(post.post_type)}`
                  : "פוסט חדש"}
              </small>
              <h2 id="sc-editor-h">{post ? post.title : "פוסט חדש"}</h2>
            </div>
            <button
              type="button"
              className="adm-x"
              onClick={onClose}
              aria-label="סגירה"
            >
              ×
            </button>
          </div>

          {post?.status === "failed" && post.error ? (
            <p className="adm-alert sc-gap">הפרסום נכשל: {post.error}</p>
          ) : null}
          {post?.status === "published" && post.published_at ? (
            <p className="sc-note">
              פורסם ב{israelLocalInput(post.published_at).replace("T", " בשעה ")}
            </p>
          ) : null}
          {post?.status === "published" && post.external_url ? (
            <p className="sc-gap">
              <a
                className="sc-link"
                href={post.external_url}
                target="_blank"
                rel="noopener noreferrer"
              >
                לפוסט שפורסם
              </a>
            </p>
          ) : null}

          {post === null && onCreateFromIndex ? (
            <NewPostSteps
              category={category}
              type={postType}
              onCategory={(c) => {
                setCategory(c);
                setPostType(c.types.find((t) => t.available) ?? null);
              }}
              onType={setPostType}
            />
          ) : null}

          {post === null && !category.free && onCreateFromIndex ? (
            <>
              {postType?.input === "index" ? (
                <section className="sc-step">
                  <h3>
                    <span className="sc-step__n">3</span>מדד
                  </h3>
                  <IndexPicker
                    busy={busy}
                    typeLabel={postType.label}
                    onPick={(indexId, officeId) =>
                      onCreateFromIndex(indexId, postType.key, officeId)
                    }
                  />
                </section>
              ) : null}
              {postType?.input === "session" && onCreateFromSession ? (
                <section className="sc-step">
                  <h3>
                    <span className="sc-step__n">3</span>ישיבה
                  </h3>
                  <SessionPicker busy={busy} onPick={onCreateFromSession} />
                </section>
              ) : null}
              {error ? (
                <p className="adm-alert sc-gap" role="alert">
                  {error}
                </p>
              ) : null}
            </>
          ) : (
            <>
              <div className="sc-image sc-gap">
                {canExpand ? (
                  <button
                    type="button"
                    className="sc-expand"
                    onClick={() => setExpanded(true)}
                    aria-label="הגדלת התמונה"
                    title="הגדלת התמונה"
                  >
                    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
                      <path
                        d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </button>
                ) : null}
                {post?.image_urls?.length ? (
                  post.image_urls.map((url) => (
                    <img key={url} src={url} alt="תמונת הפוסט" />
                  ))
                ) : hasCard && post?.visual ? (
                  <div style={{ width: "100%" }}>
                    <CardPreview visual={post.visual} platform={platform} />
                    <p>
                      {imageBusy
                        ? "שומר את התמונה…"
                        : "תצוגה מקדימה. התמונה עוד לא נשמרה."}
                    </p>
                  </div>
                ) : (
                  <p>אין תמונה לפוסט הזה.</p>
                )}
              </div>
              {post?.visual?.card && onMakeImage && !readOnly ? (
                <p className="sc-note">
                  <button
                    type="button"
                    className="adm-btn adm-btn--quiet"
                    disabled={imageBusy}
                    onClick={onMakeImage}
                  >
                    {post.image_paths?.length
                      ? "יצירת התמונה מחדש"
                      : "שמירת התמונה"}
                  </button>
                </p>
              ) : null}

              {post?.status === "draft" &&
              post.visual?.template === "committee" &&
              onHeadline ? (
                <HeadlineEditor
                  key={`${post.id}:${aiFacts?.headline ?? ""}`}
                  headline={aiFacts?.headline ?? ""}
                  quotes={aiFacts?.quotes ?? []}
                  busy={Boolean(imageBusy) || busy}
                  onSave={onHeadline}
                />
              ) : null}

              <div className="sc-form">
                <div className="sc-row">
                  <label>
                    <span>פלטפורמה</span>
                    <select
                      className="adm-select"
                      value={platform}
                      disabled={readOnly}
                      onChange={(e) =>
                        setPlatform(e.target.value as SocialPlatform)
                      }
                    >
                      {PLATFORMS.map((p) => (
                        <option key={p} value={p}>
                          {PLATFORM_LABELS[p]}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    <span>מועד פרסום (שעון ישראל)</span>
                    <input
                      type="datetime-local"
                      value={when}
                      disabled={readOnly}
                      onChange={(e) => setWhen(e.target.value)}
                    />
                  </label>
                </div>
                <label>
                  <span className="sc-count">
                    טקסט הפוסט
                    <b
                      className={
                        flags.length > flags.limit ? "is-bad" : undefined
                      }
                    >
                      {flags.length}/{flags.limit}
                    </b>
                  </span>
                  <textarea
                    dir="rtl"
                    rows={9}
                    value={body}
                    disabled={readOnly}
                    onChange={(e) => setBody(e.target.value)}
                  />
                </label>

                <ul className="sc-flags" aria-live="polite">
                  {flags.issues.length === 0 ? (
                    <li className="is-ok">עובר את בדיקת הדגלים האדומים</li>
                  ) : (
                    flags.issues.map((issue) => (
                      <li
                        key={issue.code}
                        className={
                          issue.severity === "error" ? "is-bad" : "is-warn"
                        }
                      >
                        {issue.message}
                      </li>
                    ))
                  )}
                </ul>

                <label>
                  <span>הערות</span>
                  <input
                    value={notes}
                    disabled={readOnly}
                    onChange={(e) => setNotes(e.target.value)}
                  />
                </label>
              </div>

              {post?.facts ? (
                <details className="sc-facts">
                  <summary>נתוני המקור שהטקסט מבוסס עליהם</summary>
                  <pre dir="ltr">{JSON.stringify(post.facts, null, 2)}</pre>
                </details>
              ) : null}

              {actions.includes("mark_published") ? (
                <div className="sc-form">
                  <label>
                    <span>קישור לפוסט שפורסם (לא חובה)</span>
                    <input
                      type="url"
                      dir="ltr"
                      placeholder="https://"
                      value={postUrl}
                      onChange={(e) => setPostUrl(e.target.value)}
                    />
                  </label>
                </div>
              ) : null}

              {error ? (
                <p className="adm-alert sc-gap" role="alert">
                  {error}
                </p>
              ) : null}

              <div className="sc-actions">
                {post === null ? (
                  <button
                    type="button"
                    className="adm-btn adm-btn--blue"
                    disabled={busy || !body.trim()}
                    onClick={() =>
                      onCreate({
                        title: titleFromBody(body),
                        body,
                        platform,
                        scheduled_at: when ? israelLocalToIso(when) : null,
                      })
                    }
                  >
                    יצירת טיוטה
                  </button>
                ) : (
                  actions.map((action) => (
                    <button
                      key={action}
                      type="button"
                      className={
                        action === "schedule"
                          ? "adm-btn adm-btn--blue"
                          : action === "reject"
                            ? "adm-btn adm-btn--quiet sc-reject"
                            : "adm-btn adm-btn--quiet"
                      }
                      disabled={
                        busy || (action === "schedule" && (!flags.ok || !when))
                      }
                      title={
                        action === "schedule" && !flags.ok
                          ? "תקנו את הדגלים האדומים קודם"
                          : undefined
                      }
                      onClick={() => {
                        if (action !== "mark_published") {
                          onAction(action, action === "restore" ? {} : edit());
                        } else if (
                          window.confirm(
                            "לסמן שהפוסט כבר פורסם? הסימון רק נרשם כאן, שום דבר לא נשלח. אחרי הסימון אי אפשר לערוך את הפוסט.",
                          )
                        ) {
                          onAction(action, { ...edit(), external_url: postUrl });
                        }
                      }}
                    >
                      {ACTION_LABELS[action]}
                    </button>
                  ))
                )}
              </div>
              {post && actions.includes("schedule") ? (
                <p className="sc-note">
                  אישור ותזמון הוא ההוראה לפרסם את הפוסט הזה במועד שנבחר.
                </p>
              ) : null}
            </>
          )}
        </div>
      </aside>
      {expanded && post && typeof document !== "undefined"
        ? createPortal(
            <div
              className="sc-lightbox"
              role="dialog"
              aria-modal="true"
              aria-label="תמונת הפוסט בגודל מלא"
              onClick={() => setExpanded(false)}
            >
              <button
                type="button"
                className="sc-lightbox__x"
                onClick={() => setExpanded(false)}
                aria-label="סגירה"
              >
                ×
              </button>
              <div
                className="sc-lightbox__frame"
                onClick={(e) => e.stopPropagation()}
              >
                {savedImage ? (
                  <img src={savedImage} alt="תמונת הפוסט" />
                ) : post.visual ? (
                  <CardPreview visual={post.visual} platform={platform} />
                ) : null}
              </div>
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
