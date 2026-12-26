export type UnlinkElectionCandidatePersonInput = {
  candidateId: number
  partyId: number
  personId: number
}

export type UnlinkElectionCandidatePersonResult =
  | { ok: true; personId: number }
  | { ok: false; error: string }

export async function unlinkElectionCandidatePerson(
  input: UnlinkElectionCandidatePersonInput,
): Promise<UnlinkElectionCandidatePersonResult> {
  const response = await fetch('/api/elections/unlink-candidate-person', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(input),
  })

  const body = (await response.json()) as UnlinkElectionCandidatePersonResult
  if (!response.ok) {
    return body.ok === false
      ? body
      : { ok: false, error: 'ניתוק הקישור נכשל' }
  }

  return body
}
