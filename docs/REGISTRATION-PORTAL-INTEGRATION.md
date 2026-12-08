# MCCIA Feed-O-Meter: registration portal integration

How participants get from the registration portal into Feed-O-Meter, and how the portal gets the personalised links it sends on WhatsApp.

## Overview

```mermaid
sequenceDiagram
  participant Portal as Registration portal
  participant API as Feed-O-Meter backend
  participant WA as WhatsApp
  participant Phone as Participant's phone
  Portal->>API: POST /programs/{id}/participants/sync (X-Api-Key)
  API-->>Portal: created / updated / errors
  Portal->>API: GET /programs/{id}/links (X-Api-Key)
  API-->>Portal: one link per participant
  Portal->>WA: send personalised message (end of session)
  Portal->>API: POST /programs/{id}/links/mark-sent
  WA-->>Phone: tap link
  Phone->>API: GET /me (X-Participant-Token)
  API-->>Phone: "Hi Rahul, Effective Communication, ABC Pvt Ltd"
```

1. An admin creates the program in Feed-O-Meter. Its `external_program_id` is the portal's program ID, so the portal can find it.
2. The portal pushes the registered participants (`sync`). It can call this as often as it likes; it is an upsert.
3. Feed-O-Meter creates one **access token** per participant per program.
4. At the end of a session, the portal fetches the links and sends each person their own link on WhatsApp.
5. The person taps the link. Feed-O-Meter already knows who they are: no login, no OTP.

## Authentication

The portal is a server, not a person. It calls with a shared API key:

```
X-Api-Key: <portal key>
```

- The key is created by the backend and stored as a secret on the portal server. **Never** put it in a browser or a WhatsApp message.
- Rotate it by issuing a new key, updating the portal, then revoking the old one.
- An admin Bearer token (not the `presenter` role) also works on these endpoints, for manual imports from the admin screens.
- Mock backend key: `dev-portal-key`, or set `MOCK_PORTAL_API_KEY`.

## Finding the program

Endpoints use Feed-O-Meter's program `id`. To find it from the portal's own program ID (`external_program_id`, entered when the program is created in Feed-O-Meter):

```
GET /external-programs/2868
X-Api-Key: <portal key>
```

This returns the `Program`, including its `id`. `NOT_FOUND` means nobody has created the program in Feed-O-Meter yet, or its `external_program_id` was left empty.

## Pushing participants

```
POST /programs/{id}/participants/sync
Content-Type: application/json
X-Api-Key: <portal key>
```

```json
{
  "participants": [
    {
      "registration_id": "REG-118-001",
      "external_participant_id": null,
      "full_name": "Rahul Sharma",
      "mobile": "+91 98765 43210",
      "email": "rahul.sharma@abc-pvt.test",
      "employee_code": "ABC1001",
      "department": "Sales",
      "designation": "Executive"
    }
  ],
  "remove_missing": false
}
```

| Field                                                 | Required | Meaning                                                                                                                                                                                                                                                                                        |
| ----------------------------------------------------- | -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `registration_id`                                     | no       | The portal's `registration_id`. **One registration can include several participants, so it is a group label**: it is not unique and is never used to recognise a person. Stored in `program_participants.external_registration_id` and shown in reports. Leave it out for people added by hand |
| `external_participant_id`                             | no       | The portal's id for **this one person**, if it has one (the same for a person across programs). **To be confirmed with the portal team.** Stored in `participants.external_participant_id`. This is what lets the sync recognise the same person on the next push                              |
| `full_name`                                           | yes      |                                                                                                                                                                                                                                                                                                |
| `mobile`                                              | yes      | Any format. Feed-O-Meter cleans it (see BACKEND-RULES.md §1). Invalid numbers come back in `errors`                                                                                                                                                                                            |
| `email`, `employee_code`, `department`, `designation` | no       | Shown in reports                                                                                                                                                                                                                                                                               |
| `remove_missing`                                      | no       | `true` = revoke the links of registered participants of this program who are **not** in this list (cancellations). Walk-ins are never removed                                                                                                                                                  |

How each row is matched (first match wins):

1. Same `external_participant_id` → that person (a new enrolment if they are not in this program yet). Also across programs.
2. No id: the same **name and the same cleaned mobile number** already enrolled in **this program** → the same person listed again. This makes a second push (or a re-imported Excel file) update people instead of adding them twice. The name comparison ignores case, spaces and punctuation.
3. Otherwise → a new person.

**A mobile number on its own never matches anyone**, and neither does `registration_id`: offices share one number among many colleagues, and one registration can cover many people. Two people with the same number but different names are always two people.

The person's details are updated with the latest values. A walk-in who later appears in the registration list becomes `source = registration`.

Response:

```json
{
  "created": 1,
  "updated": 1,
  "unchanged": 28,
  "removed": 0,
  "errors": [
    {
      "index": 2,
      "registration_id": "REG-118-032",
      "code": "MOBILE_INVALID",
      "message": "Mobile \"12345\" is not a valid 10 digit number"
    }
  ]
}
```

Rows with errors are skipped; the others are saved. The request never fails because of one bad row.

> **Answered by the portal team:** `registration_id` is one per registration, and one registration can include several participants (so it is a group, not a person), and two participants can share a mobile number.
>
> **Still open (sent to the portal team):** does each participant have their own id inside a registration? If yes, please send it as `external_participant_id`. And can the portal make each participant's **own** mobile number required? If a company contact's number is entered for everyone, every personal link goes to that one phone.

## Getting the links

```
GET /programs/{id}/links
X-Api-Key: <portal key>
```

```json
{
  "program_id": "…",
  "items": [
    {
      "program_participant_id": "6f0c…",
      "registration_id": "REG-118-001",
      "full_name": "Rahul Sharma",
      "mobile": "9876543210",
      "link_url": "https://pulse.example.org/p/Q2x4V0m3c1Jk9hT…",
      "token_expires_at": "2027-01-12T18:29:59.000Z",
      "link_status": "not_sent"
    }
  ]
}
```

Revoked enrolments are left out. `mobile` is clean; add the `91` country code when sending on WhatsApp.

After sending, tell Feed-O-Meter, so admins can see the link status:

```
POST /programs/{id}/links/mark-sent
{ "program_participant_ids": ["6f0c…", "…"], "sent_at": "2026-12-13T11:00:00.000Z" }
```

## Link formats

| Link                                             | Opens                                                                                                        |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------ |
| `https://<app>/p/{token}`                        | Participant home: "Hi Rahul". Lists the program's open sessions; if exactly one is open, it goes straight in |
| `https://<app>/p/{token}/s/{sessionId}`          | One session directly (for example, the quiz link)                                                            |
| `https://<app>/join` (optionally `?code=123456`) | Backup: 6-digit code + mobile + name, for anyone whose link failed                                           |

`<app>` is the Feed-O-Meter frontend address (`NEXT_PUBLIC_APP_BASE_URL`, for example `https://pulse.mccia.org.in`). The backend builds `link_url` from its own setting for the same address, so both must match.

## Tokens

- 32 random bytes, base64url: 43 characters of letters, digits, `-` and `_`. Safe in a URL without escaping.
- They contain **no** name, mobile number or ID, and cannot be guessed.
- One token per person per program. The same link works for every session of that program, and can be opened many times on any device: it is the person's identity for that program.
- **Expiry**: the program's end date (23:59 IST) + 30 days. After that the link shows a friendly "This link has expired" page with the join code option.
- **Regenerate** (admin, for example when a link was forwarded to the wrong person): the old link stops working at once ("This link is no longer active") and a new one is created. Fetch `GET /links` again and resend it to that person.
- **Revoke** (removed from the program, `remove_missing`): the link stops working.
- If a person taps "Not you?", the admin sees a wrong-link flag on that participant. The link is not revoked automatically; the admin decides.

## Sample WhatsApp message

Keep it short; the link preview shows "MCCIA Feed-O-Meter". **Every message starts with the recipient's own name.** When several people share one mobile number, the same phone receives several messages, and the name at the top says whose link each one is. Suggested template (WhatsApp Business template variables in `{{ }}`):

```
Hi {{1}},

Thank you for attending *{{2}}* with MCCIA today.

Please share your feedback and take the quiz here (takes 3 minutes):
{{3}}

This link is personal to you. Please do not forward it.

– MCCIA Capacity Building Team
```

`{{1}}` = first name, `{{2}}` = program title, `{{3}}` = `link_url`.

For a quiz that runs live in the hall, send the session link (`/p/{token}/s/{sessionId}`) just before the quiz starts. Anyone who cannot open it uses the code shown on the projector at `/join`.

## Testing against the mock

1. `npm run dev`, then open `http://localhost:3000/dev` (Dev tools) to see program ids and sample links.
2. In PowerShell:

```powershell
$h = @{ "X-Api-Key" = "dev-portal-key"; "Content-Type" = "application/json" }
$programId = "<program id from Dev tools>"
Invoke-RestMethod -Method Get -Uri "http://localhost:3000/api/mock/programs/$programId/links" -Headers $h
$body = '{"participants":[{"registration_id":"REG-NEW-1","full_name":"Test Person","mobile":"+91 70000 12345"}]}'
Invoke-RestMethod -Method Post -Uri "http://localhost:3000/api/mock/programs/$programId/participants/sync" -Headers $h -Body $body
```

On Mac or Linux:

```bash
curl -s -H "X-Api-Key: dev-portal-key" http://localhost:3000/api/mock/programs/$PROGRAM_ID/links
```
