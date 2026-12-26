import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from manual_overrides import apply_static_mk_image  # noqa: E402


class FakeQuery:
    def __init__(self, sb):
        self.sb, self.filters, self.changes = sb, {}, None

    def select(self, _columns):
        return self

    def update(self, changes):
        self.changes = changes
        return self

    def eq(self, column, value):
        self.filters[column] = value
        return self

    def execute(self):
        rows = [r for r in self.sb.people if all(r.get(k) == v for k, v in self.filters.items())]
        if self.changes:
            for row in rows:
                row.update(self.changes)
        self.data = [dict(r) for r in rows]
        return self


class FakeSupabase:
    def __init__(self, people):
        self.people = people

    def table(self, _name):
        return FakeQuery(self)


def apply(people, member_ids):
    sb = FakeSupabase(people)
    return apply_static_mk_image(
        sb, "אלי כהן", "new.jpeg", manual_column_ready=True, member_ids=member_ids
    )


class StaticMkImageTest(unittest.TestCase):
    def test_same_name_outside_the_knesset_is_untouched(self):
        people = [
            {"id": 1, "full_name": "אלי כהן", "image_url": None},
            {"id": 2, "full_name": "אלי כהן", "image_url": None},
        ]
        self.assertTrue(apply(people, {1}))
        self.assertEqual([p["image_url"] for p in people], ["new.jpeg", None])

    def test_no_member_with_that_name_is_unmatched(self):
        people = [{"id": 2, "full_name": "אלי כהן", "image_url": "old"}]
        self.assertFalse(apply(people, {1}))
        self.assertEqual(people[0]["image_url"], "old")

    def test_hand_set_photo_is_kept(self):
        people = [
            {"id": 1, "full_name": "אלי כהן", "image_url": "mine", "manual_fields": ["image_url"]}
        ]
        self.assertFalse(apply(people, {1}))
        self.assertEqual(people[0]["image_url"], "mine")


if __name__ == "__main__":
    unittest.main()
