# 01. A static site

A folder of HTML, zipped, given on **Services**: it answers at once at an address of its own, open
to anyone on this computer; then one pick in its **Settings** puts it behind authwall, which asks
a visitor to sign in first.

**Before it starts:** a fresh serviceman with no services but `authwall` as
[00](00-authwall.md) leaves it (its user `demo`, password `demo-pass-1234`); `my-site.zip`, a folder
whose `index.html` is titled "My site", at the top of the zip.

## Flowchart

- `have`, a step: my-site.zip, index.html at the top; picked
- `give`, a question: how is it given? On **Services**; or with `curl` to `PUT /api/v1/apps` (not shown)
- `ready`, a step: my-site.localhost answers
- `wall`, a question: behind authwall? Yes, its Sign-in; no: `open`, anyone opens it
- `signed`, a question: is the visitor signed in? No; yes: `straight`, the site at once
- `signin`, a step: authwall asks to sign in
- `right`, a question: is the password right? Yes; no: `refused`, the sign-in stays
- `site`, the end: the site, for demo

## Steps

### 1. have

- **Do:** open **Services**, `http://serviceman.localhost:3001/services`.
- **See:** the drop card, "Drop a .zip, a folder, an .html page or a .php file".
- **Say:** This is Services. A small site is a zip, with its index.html at the top.

### 2. give

- **Do:** click the drop card; in the window that opens, pick `my-site.zip`, **Open**.
- **See:** the card says my-site is ready, with its address and **Open**.
- **Say:** Click the drop card, or drop the zip on it. serviceman unpacks it and gives it an address.

### 3. ready

- **Do:** nothing: read the card.
- **See:** the address starts `http://my-site.localhost:3000`.
- **Say:** It answers at once, at my-site dot localhost, on this computer.

### 4. open

- **Do:** open that address.
- **See:** the page titled "My site".
- **Say:** Open it, and anyone on this computer sees the site. Nothing is asked.

### 5. wall

- **Do:** back on **Services**, **Details** on my-site's card; in its **Settings**, **Edit** on **Addresses**; under **Sign-in** pick **behind authwall**; **Save**.
- **See:** "behind authwall" beside its address, and on Services a lock before the address on its card.
- **Say:** In its Settings, one pick puts it behind authwall. Its card shows a lock.

### 6. signin

- **Do:** open the site's address again.
- **See:** authwall's sign-in page, its address under `/auth/sign-in`.
- **Say:** Now a visitor who has not signed in is sent to authwall first.

### 7. refused

- **Do:** type `demo` and a wrong password; **Sign in**.
- **See:** the sign-in page again, saying the password is invalid.
- **Say:** A wrong password is refused, and the site stays closed.

### 8. site

- **Do:** type `demo` and `demo-pass-1234`; **Sign in**.
- **See:** the site, at `http://my-site.localhost:3000/`.
- **Say:** The right one lets demo in, straight to the site.

### 9. straight

- **Do:** reload the page.
- **See:** the site again, no sign-in.
- **Say:** Signed in, a visit goes straight to the site.
