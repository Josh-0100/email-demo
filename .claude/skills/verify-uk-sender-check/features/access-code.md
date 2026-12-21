# Access code gate

## Sub-features

- `/api/check` returns 401 "Access code needed…" without the right `x-access-code` header
- The page reads `?code=` from the link into the Access code box
- A visit without the code shows the error box when Check is clicked
- The API returns 500 if the server has no `ACCESS_CODE` set

## How to get to it (user POV)

Open the plain address without `?code=` and click Check, or call the API from a script without the header.

## Driving it with curl and the gstack browser

`curl -X POST --data-binary "<csv>" http://localhost:3210/api/check` gives 401, and so does `-H "x-access-code: wrong"`. In the browser, `goto /`, `click button`, `wait .error`, and the error text contains "Access code needed".

## Gotchas

- On Vercel the code is the `ACCESS_CODE` env var (sensitive). Changing it needs a redeploy.
- The gate runs before the key check, so a 401 says nothing about whether the Companies House key is set.
