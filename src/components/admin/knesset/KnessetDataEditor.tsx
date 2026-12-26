'use client'

import Link from 'next/link'
import { useState } from 'react'
import { formatKnessetLabel, useKnessetList } from '../../../hooks/useKnessetList'
import { useKnessetFactions } from '../../../hooks/useKnessetFactions'
import { useKnessetMembershipEdits } from '../../../hooks/useKnessetMembershipEdits'
import { KnessetServerGate } from './KnessetServerGate'
import { MembersTab } from './MembersTab'
import { FactionsTab } from './FactionsTab'
import './knesset-admin.css'

type Tab = 'members' | 'factions'

/** /admin/knesset: manual edits to MKs (people + membership faction) and faction metadata. */
export function KnessetDataEditor() {
  return (
    <KnessetServerGate>
      <EditorBody />
    </KnessetServerGate>
  )
}

function EditorBody() {
  const { knessets, loading: listLoading, error: listError } = useKnessetList()
  const [picked, setKnessetId] = useState<number | null>(null)
  const [tab, setTab] = useState<Tab>('members')
  // Until a term is picked, show the active one.
  const knessetId = picked ?? (knessets.find((t) => t.isActive) ?? knessets[0])?.id ?? null

  const term = knessets.find((item) => item.id === knessetId) ?? null
  const factionsState = useKnessetFactions(knessetId)
  const membersState = useKnessetMembershipEdits(knessetId)

  return (
    <>
      <nav className="ad-crumbs" aria-label="פירורי לחם">
        <Link href="/admin/pipelines">ניהול</Link>
        <span aria-hidden="true">/</span>
        <span>נתוני הכנסת</span>
      </nav>
      <div className="ad-title">
        <div>
          <h1>עריכת נתוני הכנסת</h1>
          <p>
            תיקון ידני של פרטי חברי הכנסת והסיעות במסד הנתונים. שדות שנערכים כאן מסומנים
            כידניים, והסנכרון הלילי לא דורס אותם.
          </p>
        </div>
      </div>

      {listError ? (
        <p className="ad-alert ad-sec" role="alert">
          טעינת רשימת הכנסות נכשלה: {listError}
        </p>
      ) : null}

      <div className="ad-filters ad-sec">
        <label>
          <span className="ad-sr">כנסת</span>
          <select
            className="ad-select"
            value={knessetId ?? ''}
            disabled={listLoading || knessets.length === 0}
            onChange={(event) => setKnessetId(Number(event.target.value))}
          >
            {knessets.map((item) => (
              <option key={item.id} value={item.id}>
                {formatKnessetLabel(item)}
                {item.isActive ? ' · פעילה' : ''}
              </option>
            ))}
          </select>
        </label>
        <div className="ad-seg" role="group" aria-label="סוג נתונים">
          <button
            type="button"
            aria-pressed={tab === 'members'}
            onClick={() => setTab('members')}
          >
            חברי כנסת
            <small>{membersState.loading ? '…' : membersState.members.length}</small>
          </button>
          <button
            type="button"
            aria-pressed={tab === 'factions'}
            onClick={() => setTab('factions')}
          >
            סיעות
            <small>{factionsState.loading ? '…' : factionsState.factions.length}</small>
          </button>
        </div>
      </div>

      {tab === 'members' ? (
        <MembersTab key={`m-${knessetId}`} state={membersState} factions={factionsState.factions} />
      ) : (
        <FactionsTab
          key={`f-${knessetId}`}
          state={factionsState}
          isActiveTerm={Boolean(term?.isActive)}
        />
      )}
    </>
  )
}
