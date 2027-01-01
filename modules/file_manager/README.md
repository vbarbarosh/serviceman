# file_manager

A file manager for a web page: walk folders, filter and sort them, tick names, one by one or
by a rectangle dragged over them, to rename, move, delete or download, make folders, upload
files or a whole folder by picker, drop or Ctrl+V, open a text file in an editor and save it,
and open any file in a tab of its own, served as what it is — a video seeks, a page finds its
neighbours. A big file goes up in parts and carries on after a dropped connection or a closed
page, and a file can be copied from one disk to another by the server.

The rectangle is the host's table's (`data_table.js`): a drag from a row's empty part, not its
name or its box, ticks every row it crosses, and the page scrolls while the pointer is at the top
or bottom edge of what scrolls it; Ctrl, Shift or Cmd held keeps the names ticked before, and Esc
puts them back as they were. The click it ends in opens no folder.

A folder of more than 200 names has only the rows near the view on the page, and gaps as tall as
the others (the table's `rows_widest`), so one of ten thousand opens, scrolls and is left as fast
as one of ten. **Filter** looks in all of its names; the browser's own find sees only
the rows that are on the page.

It has two halves and knows nothing of where the files are. The page half is a Vue
component that talks to an HTTP API under one base URL. The server half is that API, as one
request handler that asks a **disk** for everything. The host gives the disk, mounts the
handler at the base, and decides who may ask.

serviceman is the first host: its Remote tab is this component, and its disk is a machine
reached over the link that machine's agent dialled.

## Layout

    server/file_manager_serve.js   the HTTP API, given a disk
    server/file_manager_manifest.js its kinds of items and the commands on them
    server/transfer_queue.js       copies from one disk to another, in parts, run by the server
    server/transfer_store.js       what is kept of those copies over a restart of the server
    server/tar_parser.js           a tar read as its bytes come, for the tar upload
    server/file_manager_transfers_serve.js   the HTTP API of those copies
    server/file_manager_transfers_manifest.js   their kind and its commands
    ui/file_manager.js             the component
    ui/copy_progress.js            one copy as a panel: the graph, speed, time left, files and size
    ui/copy_sampler.js             the speed across a copy, sampled for that graph
    ui/upload_queue.js             the uploads, kept by the page so they outlive the component
    ui/rename_said.js              what the bar says of a rename or a move that did not all go
    ui/place_said.js               what it says of the folder a copy or a move is to go into
    ui/data_transfer_read.js       what a drop or a paste carries, a folder read file by file
    ui/markdown_view.js            a Markdown file as it reads, in the editor's place
    ui/file_manager.css            the component's rules
    vendor_src/codemirror.js       what the editor takes from CodeMirror, for the host to bundle
    tests/                         the API over a disk held in memory
    app/                           the File Manager as an app of its own (As an app)

## The API

What it holds and does is written down in `server/file_manager_manifest.js`, for a host to route,
give rights and show by: its kinds of items and the commands on them, in
[the shape every module has](../../README.md#modules).

Under the base the host mounts it at — serviceman's is `/api/v1/remotes/<name>/fs`:

| Door | What it does |
|---|---|
| `GET <base>?path=<dir>` | one folder: `{path, items: [{name, kind: dir or file, size, mtime_ms}]}`; no path is the disk's starting folder |
| `GET <base>?path=<dir>&tree=1&hash=sha256&skip=<names>` | every name under the folder, at any depth, in one answer or as events (below) |
| `GET <base>/file/<path>` | the file, with its content type; `HEAD` for the size; one `bytes=` range as 206 |
| `GET <base>/tar?dir=<dir>&names=<a>&names=<b>` | several names of one folder as one tar |
| `POST <base>/rename` `{from, to}` | a name carried to another, another folder included; a name that is there is never replaced (below) |
| `POST <base>/delete` `{path}` | a file or a whole folder, gone |
| `POST <base>/mkdir` `{path}` | the whole path made, as `mkdir -p` does |
| `POST <base>/upload?dir=<dir>&name=<name>` | the body as a file: `{path, bytes, replaced}` |
| `POST <base>/upload/tar?dir=<dir>` | many files and folders as one tar, written as the bytes come: `{files, bytes}` once the body is over (below) |
| `GET <base>/upload/part?dir=&name=&id=` | how much of a file in parts is in: `{received}` |
| `POST <base>/upload/part?dir=&name=&id=&offset=` | one part, written at `offset`: `{received}` |
| `POST <base>/upload/finish?dir=&name=&id=&size=` | the parts become the file once `size` bytes are in: `{path, bytes, replaced}` |
| `POST <base>/upload/cancel?dir=&name=&id=` | what came of the parts goes |
| `GET <base>/watch?path=<dir>&tree=1&skip=<name>` | the folder watched, as server-sent events while the request stays open (below) |
| `GET <base>/room?path=<dir>` | the room left on the folder's disk, for an upload to check it fits: `{bytes_free, inodes_free}`, `inodes_free` null where the disk counts none; a folder not made yet is measured at the nearest one that is |

A refusal of the disk is a 502 with `{error}`; a request the API cannot take is a 400; a disk
that keeps no parts answers the part doors with 501, and one that cannot say its room (an agent
from before 1.14.0) answers `room` with 501, so the page uploads without checking.

### A rename replaces nothing

`POST <base>/rename` onto a name that is there is refused by the disk, where the rename is
made: a 502 with `{"error": "<name> is there already"}` (a machine's disk says its name first,
`laptop: report.txt is there already`), and both names stay as they were. Whatever is
there counts: a file, a folder, full or empty, a link, leading somewhere or nowhere. Nothing is
moved into a folder of that name either. A name carried onto itself is `{}`, with nothing done.

The page says so before it asks when the folder it shows holds the name: Rename is off, with
the reason under it. Its list may be old, and a move goes to a folder it does not show, so the
disk has the last word: the question stays open with what was typed, and the note under it says
the disk's words. Of several names moved, the ones taken there stay, ticked, and the rest go:
`2 of 3 moved, 1 left: laptop: b.txt is there already`. To put one file in the
place of another, delete that one first.

An upload and a copy between disks are another matter: a file of the same name is written
over, and the answer says `replaced: true`. The page asks before it does either
([What is there already](#what-is-there-already)).

### Many files as one tar

`POST <base>/upload/tar?dir=<dir>` takes a whole drop as one stream, the way
`tar | pv | socat` sends it: the page only watches the bytes go, and no file waits for the one
before it to be confirmed. The body is a tar (ustar; a longer name as GNU's `././@LongLink` or
a pax `path`, or in ustar's prefix), its names relative to the folder and `/`-separated. Files
and folders are made, folders as needed; any other entry (a symlink, a device) is passed over. The
machine writes each file beside its name until its last byte is in, then gives it the name and the
time the tar says, so after a cut stream a listing tells by name, size and time which files are
whole; a file cut halfway is not there at all. The second name of a file that has two (a hard
link) comes without bytes, and becomes a file of its own with those of the first. A container's
disk is docker's own unpack, which keeps the times too but writes a file under its name as it
comes, and a hard link as one.

Every name is read by the server on the way through. A name that is absolute or walks out with
`..`, a size that is not a whole number of bytes (`the tar is broken: the size of "a/b.txt" is
not a whole number of bytes`), a body that is not a tar, or one that ends before the tar does,
is a 400: before the disk is asked when it is the first entry, otherwise after the entries
before it are written. A time the tar does not say, or one before 1970, is the start of 1970,
and a mode it does not say gives no run bits: no file is refused for either. A body that
names nothing in its first two megabytes is not kept by the server either: the disk is asked,
and takes the body as it comes. The answer, when the body is over, is `{files, bytes}`: the
files written and their bytes. A disk that takes no tar (an agent from before 1.14.0) answers
501, and the page sends the files one by one.

### A file in parts

The page draws an id for each upload of more than 1 MB and keeps it in `localStorage` under the
file (folder, name, size, date), so the same file chosen again for the same folder carries on
where it was.
Each part is 8 MB; a 413 from anything in front of the server halves it, down to 256 KB. A
part that fails for any other reason is tried again after 1, 2, 4… up to 30 seconds, and the
disk is asked first how much is in, so a part whose answer was lost is sent again from where
it began and written over. The disk keeps the parts beside the file, as
`.<name>.<id>.part`, so the rename that finishes them is one step on one disk; until then the
file's name is left as it was. Cancel drops the part. A part left by an upload nobody carries
on stays, as a dot file, until it is deleted.

### A whole tree

`GET <base>?path=<dir>&tree=1` reads every name under the folder, at any depth, in one request:
what a program copying a folder asks first, to know what is already there. Every name is one
object of one shape, its keys always in this order:

    [
        {"type": "file",  "path": "a.txt",        "size": 3,    "mtime_ms": 1760280000000, "sha256": "…"},
        {"type": "dir",   "path": "src",          "size": null, "mtime_ms": 1760280000000},
        {"type": "link",  "path": "src/latest",   "size": null, "mtime_ms": 1760280000000, "target": "../a.txt"},
        {"type": "other", "path": "run/app.sock", "size": null, "mtime_ms": 1760280000000},
        {"type": "error", "path": "closed",       "error": "EACCES: permission denied"},
        {"type": "end"}
    ]

- `type` is `file`, `dir`, `link`, `other` (a socket, a pipe, a device) or `error`; `size` is
  null but for a file. A link is said with its `target` and never followed.
- `path` is relative to the folder asked, `/` between its parts; one JSON is sorted by it.
- `hash=sha256` gives each file its `sha256`. The disk keeps each hash while the file's size,
  time and inode stay, so a second walk over files that did not change reads none of them.
- `skip` names what is left out and never descended into, wherever it is:
  `skip=.git,node_modules`, or `skip` given several times.
- Something that could not be read is an `error` object with its `path`, and the walk goes on:
  a folder that cannot be opened (it is still listed as a `dir`), or a name that is not UTF-8,
  `�` standing in its `path` for what could not be read. A file whose hash could not be
  read stays a `file`, with `"sha256": null` and an `error`. An error says the reason, never the
  machine's full path. Checking for an `error` key catches both.
- **A whole list ends with `{"type": "end"}`.** One that stopped short ends with an error object
  with no path instead: a walk that broke half way, or one JSON of more than 50,000 names,
  `{"type": "error", "error": "Over 50000 names, list cut"}`.
- One JSON is a bare array, compact, with no indents.
- Asked with `Accept: text/event-stream`, the same objects come as events, each the moment it is
  read, one plain `data:` line each, with no event names: `data: {"type": "file", …}`. Events
  have no limit; closing the request stops the walk. Read them with `fetch`: an `EventSource`
  asks again by itself when the stream closes, and would walk the tree again and again.
- `delay=<ms>`, up to 1000, spaces the events out by that much, for watching a page fill while
  it is built; the walk on the machine waits for them. It is for events only: one JSON asked
  with a delay is a 400.
- A folder that cannot be read at all is a 502 before anything is sent; a disk that cannot walk
  a tree (a container's) answers 501; a machine whose agent is from before this shape, a 400.
- Without `tree`, the answer is the one folder, as above.

`SERVICEMAN_TOKEN=$(bin/owner-token) node demos/tree-web/server.js` is a page for trying it on
serviceman's machines: a folder, a hash and names to skip, then One JSON or As events, with the
counts, the list and each request.
`tree` and `tree_events` in `demos/files-web/fs_client.mjs` are the calls to copy.

### A folder watched

`GET <base>/watch?path=<dir>` answers once the watch holds (a folder that cannot be watched is a
502), then sends one event a change, until the page closes the request:

    event: ready      {"type": "ready", "path": "/home/user/notes", "tree": false, "skip": []}
    event: created    {"type": "created", "path": "a.txt", "kind": "file", "size": 3, "mtime_ms": …}
    event: changed    {"type": "changed", "path": "a.txt", "kind": "file", "size": 6, "mtime_ms": …}
    event: removed    {"type": "removed", "path": "a.txt", "kind": "file", "size": null, "mtime_ms": null}
    event: resync     {"type": "resync", "why": "…"}
    event: error      {"error": "/home/user/notes is gone"}, and the stream ends

- `path` of an event is relative to the folder watched. A folder says created and removed, never
  changed.
- A file is told about once it has been quiet for 300 ms, so one being written is not fetched
  half way; one written for longer is told about every 5 seconds.
- `tree=1` watches every folder under it too, but the names given as `skip` (`node_modules`,
  `.git`), wherever they are. A folder made later says what it already held as created. More
  than 5000 folders is refused: each one is an inotify watch of the machine's user.
- Events say what changed, the list says what is there. Open the watch, wait for `ready`, then
  list; list again after `resync`, and after the stream ends and is opened again.
- A comment line comes every 15 seconds, so a proxy does not close a quiet watch.

## The disk

    {
        list(path)              -> {path, items}         path is null or '' for the starting folder
        stat(path)              -> {kind, size, mtime_ms, mode}
        read(path, range)       -> a readable stream     range is null or {start, end}
        tar(dir, names, {paths}) -> a readable stream    paths: names may be a/b/c under dir
        write(dir, name, req)   -> {path, bytes, replaced}
        rename(from, to)        -> {}
        remove(path)            -> {}
        mkdir(path)             -> {}

        part_stat(dir, name, id)                  -> {received}
        part_write(dir, name, id, offset, source) -> {received}   source is a readable stream
        part_finish(dir, name, id, size, mode, mtime_ms) -> {path, bytes, replaced}
                                                  a new file takes mode's run bits, and every one
                                                  the date mtime_ms, when one is said
        part_remove(dir, name, id)                -> {}
        write_tar(dir, source)                    -> {files, bytes}   what it wrote, null when it does not count

        tree(path, {hash, skip, modes})           -> a readable stream of JSON lines
                                                  modes: a folder's line says its mode too
        dir_modes([{path, mode}])                 -> {}           for an exact copy (below)
        link_create(path, target)                 -> {created}
        can(feature)                              -> true when the disk does it: folder_copy, tar_put
        room(dir, {dev})                          -> {bytes_free, inodes_free}   with dev, dev too: the
                                                  same for every folder of one file system

        copy_grant(id, secret, path)              -> {}           for a straight copy (below)
        copy_grant_end(id)                        -> {bytes}
        part_fetch(source, dir, name, id, offset, heard) -> {answer, destroy}
        tar_fetch(source, dir, heard)             -> {answer, destroy}

        box_size(source)                          -> bytes        for a copy as root (below)
        box_tar(source)                           -> a readable stream
        box_write(target, bytes, taken)           -> {bytes}
        box_fetch(source, target, heard)          -> {answer, destroy}

        watch(path, {tree, skip})                 -> a readable stream of JSON lines
    }

The four part calls are optional: without `part_write` the page sends every file in one piece.
`watch` is optional too: without it the watch door answers 501.

`rename` never replaces: when `to` is there, whatever it is, it throws `<name> is there
already`, the words a copy treats as lasting, and moves nothing into a folder. The look is
taken by the disk, as near to the rename as it can be. A machine gives a file its new name as a
second one first (`link`, which the disk refuses when the name is taken) and then takes the old
one away; a folder or a link is renamed after the look. A name that leads to the very thing
renamed, another spelling of it on a disk that folds letters, is renamed.

A disk made for a token of the control door keeps every call within the token's folders: the
machine's agent resolves each path, links included, and refuses with EACCES whatever lies
outside them. A folder of the token not there yet lists empty; the first write makes it. A
folder's copy is written through a disk kept the same way, within the folder the copy makes
(Copies between disks).

The calls that answer with an object may return a promise. `read` and `tar` return the stream
itself and may throw at once.

## Copies between disks

A file or a folder is copied from one disk to another by the server, which runs the copy: a page
that closes does not stop it. The bytes go straight from the one disk to the other where the two
reach each other, and through the server where they do not (below). The copy reads a file in
ranges from one disk and writes it in parts to the other (32 MB each), so a disk that drops is
waited for, and the copy carries on from where the other disk says it stands. One copy runs at a
time, in the order they were asked for. Each is weighed as soon as it is asked for (a file's
size, a folder walked), so the page counts every copy in line, not only the one under way; and it
is held against the room there is where it goes before its first byte does
([Room for it](#room-for-it)). Pause
stops the copy under way where it stands and starts no other; Resume carries it on from where
the disk says it stands, and a tar of small files cut by Pause goes again whole.

A copy whose bytes stand still for 30 s is cut as a dropped link would cut it, and goes on by
itself from where the disk says it stands, saying `nothing moved for 30s` and its countdown
while it waits. A link may stay up and carry nothing, and such a copy never failed by itself:
it waited until someone pressed Cancel. Bytes count as moving when they come from the disk they
are on, or when the disk they go to says it took them (`taken`), so a slow disk still taking
its last bytes is not cut. A tar that stood goes again whole the first time, and file by file
the next. The log says how far each end got, `transfer_stalled read= taken=`: the end that
stood is the one to look at. Uploads from a page wait as long.

The page says it before that. From three seconds on, the line under the copy reads `waiting for
Laptop · 12s`: the disk that is to move next, the one the bytes come from while the other has
taken all that came, else the one they go to; and no time left is told. A disk that took every
byte and never answers stands too: its step is cut, and what it was sent is ended there with it,
before it goes again. Pause and Cancel end such a step at once.

The line under a copy names the file on its way and how far that file is. A file in parts is
named by itself; the small files of a tar are named one after another, read from the tar's own
headers as its bytes pass, so a folder of thousands of photos shows each photo going. Links have
no bytes: they are counted, `1200 of 5000 links`.

A folder is walked on its disk first (`tree`), then copied in steps, each carried on from
after a drop:

- its files up to 32 MB (a part) in tars of up to 64 MB or 1000 names, with the folders that
  are empty; a tar is of the folder itself and is written into the folder the copy makes; a
  tar that fails goes file by file the next time, and so does one of which the disk says it wrote
  fewer files than went;
- each bigger file in parts, as a file alone;
- its links last, made as they were (`link_create`), so no file of the copy is written through
  one of them: a hundred are asked for at once, after the folders they stand in, since each waits
  for the disk's answer and thousands one after the other are minutes to a far machine.

It lands as `<dir>/<its name>`. A folder there already is added to, and a file of the same name
is written over, as a file copied alone is; a copy made with `there: 'keep'` leaves it as it is
instead, and brings the rest. Every file keeps the date it had, and a new one the run bits, so a
script stays runnable. A file of two names (a hard link) lands under both, each a file of its own. A file
that cannot be read or whose name is not UTF-8, a socket or a device is left out, and the copy
says how many and which. A disk without `can('folder_copy')` (an older agent) gets every file
in parts and the empty folders made each by itself, a hundred at once; when it is the one copied
to, the links are left out and said. A folder is never copied into itself.

A walk is its disk's own word, and the copy makes, writes and links under every path of it on
the other disk. A walk that names a path that is not under the folder (one from the root, or
with a `..`, a `.` or an empty part) fails the copy at once and for good, before anything is
written, and the copy says which disk and which path. A link's target is no such path: it is
kept as it was.

The disk copied to keeps a folder's copy within the folder the copy makes, `<dir>/<its name>`.
The queue asks its host for that disk kept within that folder, `disk_of(name, within)`, and
writes every folder, file and tar of the copy through it, each path told from the folder (`.`,
`./a/b`). Kept so, the disk resolves each path, links included, and refuses whatever lies
outside the folder with `EACCES: "<the path>" is outside …`. So a name a tar carries lands
inside the folder or not at all, never beside it, and a link in the folder that leads out of it
is not written through, whoever made it: a copy before, or the owner on purpose (a
`node_modules` linked to a cache elsewhere). The copy then ends for good and says so once: `a
link on desktop leads out of photos, the folder being copied:
"/home/user/incoming/photos/lib/a.txt" lies outside it, and the copy stopped`. What landed
before it stays. To have the folder copied, its owner removes the link, or copies the folder
into another place. A link that stays inside the folder is written through as before. The
folder itself is made the same way, through the disk kept within the folder copied into,
`<dir>`: a link there under the folder's own name that leads out of `<dir>` is not followed,
and the copy ends with `on desktop the name photos leads out of the folder copied into,
"/home/user/incoming": nothing was copied`; one that stays inside `<dir>` is followed as
before. Links are made as before, with the target they had: a link already there with that
target is made already, wherever it points. A file copied alone is written as before, through a
link of its name too. A host that cannot keep a disk within a folder throws from `disk_of`,
and the copy ends with its words.

### Exact copies, and copies as root

A service that moves to another machine (serviceman's `service_move`) needs more than a copy a
person makes: nothing may be lost unsaid, and a key only its owner reads has to stay so. For it
`add(from, to, keep, options)` takes:

- `options.exact`: every folder has the mode it had, and every file too, less the setuid and setgid
  bits, which belong to the machine and not to the file; and the first thing that cannot be read ends the
  copy, where a copy a person makes leaves it out and says so. The disk is asked for as
  `disk_of(name, within, exact)`. The modes of its folders are put last (`dir_modes`), since one that
  may not be written could take no files before;
- `options.without`: folders of the folder, by their paths in it, that stay out of the copy;
- `to.name`: the name it lands under, where that is not its own.

What containers write belongs to whatever users their images run as, and the user of a machine's
agent may not even read it. Such a folder, or a docker volume, goes as one tar made as root and
unpacked as root: `from.box: true`, and `to.box: {labels}`, the labels a volume there is made with.
The queue weighs it with `box_size`, and moves it with `box_tar` and `box_write`, or `box_fetch`
straight from the other disk. A tar as root cannot go on from its middle: a drop begins it again.

### Straight from one disk to the other

The queue runs every copy the same way, step after step: a part of a file, a tar of small ones.
With `straight_of` the bytes of a step need not pass the server: the disk copied **to** is asked
to fetch the step itself from the disk it is on (`part_fetch`, `tar_fetch`), and writes it as it
writes one the server sends, kept within the same folder. It tells how many bytes it read and
wrote as they go, and which file of a tar is on its way, so the line under the copy, Pause,
Cancel and a copy that stands still work as before.

- **What the disk copied from opens** is the file or the folder of that one copy
  (`copy_grant`), to whoever says the copy's `id` and a secret made for it, 32 random bytes,
  new with every try. Any other path, through a link or `..` too, is refused. The grant ends
  when the try is over, whatever came of it (`copy_grant_end`), and by itself when that disk's
  link to the server ends. The secret is in no list, no answer and no log.
- **Through the server, at once,** goes a step whose two disks do not reach each other, and no
  try is counted as failed for it. They are asked again after one step, then three, seven, up to
  63. A way that breaks halfway leaves what came: the next part goes through the server from
  there, a tar whole, and the one after is asked straight again. A way that opens and carries
  nothing for 30 s is cut as any copy is, and the rest of that copy goes through the server.
- **Within one disk** nothing is opened: it reads and writes by itself.
- **The copy says which way it goes:** `way` is `straight` or `serviceman`, through the server,
  and `way_why` then says why in words: `No route from laptop to server at 100.64.0.20:7303: no
  answer within 3 s`, `Agent on server is outdated`. It is of the
  step on its way, or of the last one once the copy is over. The page says it as **Route**,
  beside the time left, the files and the size.
- **Which of the two stands,** when one does, is told as in any copy (`waits_for`): the disk
  that fetches says how far it is four times a second, whether anything moved or not, so one
  that waits for the other is told from one that stands itself.

The host gives the queue its disks, and says which of them may fetch from which:

    const queue = transfer_queue({
        disk_of: function (name, within) {
            // the disk of that name, or null while it cannot be reached; with `within`, a
            // folder, the same disk kept within it, for a folder's copy: it starts there,
            // and refuses with `EACCES: "<the path>" is outside …` whatever a path names,
            // through links too, that is not inside; throw when it cannot be kept so
        },
        straight_of: function (from, to) {
            // {peer, why}: whether the disk named `to` may fetch from the disk named `from`
            // by itself. `why` is '' when it may, or the reason in words; `peer` is where it
            // finds that disk, handed on to part_fetch and tar_fetch, null within one disk.
            // Without straight_of every byte goes through the server, and `way` stays null
        },
        log: function (event, fields) {
        },
        // how long its bytes may stand still before a step is cut and tried again; 30 s
        stall_ms: 30000,
        // where the copies are kept over a restart of the server; without it a restart
        // forgets them
        store: transfer_store('/var/lib/host/transfers', log),
    });

A disk that writes bytes may say how many of them it took, as they go: `write_tar(dir, source,
taken)` and `part_write(dir, name, id, offset, source, taken)` call `taken(bytes)`. A machine's
disk says it each time the agent answers for the bytes it wrote. A `source` that ends with an
error ends the write, and it may do so after its last byte, while the disk has not answered.

    // every request under /transfers goes here; the host checks who may ask first
    await file_manager_transfers_serve(req, res, {queue, tail, disk_known: v => names.includes(v)});

| Door | What it does |
|---|---|
| `GET <base>` | `{items: [{id, batch, from: {disk, path}, to: {disk, dir}, name, kind, size, files, files_done, left, kept, received, phase, short, said, wait_s, ms, began_at, path, samples, now, still_ms, waits_for, way, way_why}], paused}`: `size` null until it is weighed; `batch` the same for all that was asked for at once, and `short` what one that `asks` asks ([Room for it](#room-for-it)); `kept` how many files were there already and stayed, counted in none of the other figures; `ms` how long it ran, its pauses aside; `samples` the speed across it, `[{x, y}]`, sampled every second; `now` what is on its way, `{label, size, done}`, in bytes, or with a `unit`, `link` or `folder`, how many there are and are made; `still_ms` how long nothing of a copy under way has moved, and `waits_for` the disk that is to move next; `way` how its bytes go, `straight`, `serviceman` or null before the first, and `way_why` why not straight |
| `POST <base>/there` `{from: {disk, dir, names}, to: {disk, dir}}` | before a copy: which files of these names of a folder are there already, `{files, there, newer, same, taken, names}` ([What is there already](#what-is-there-already)); nothing is copied |
| `POST <base>` `{from: {disk, path}, to: {disk, dir}, there}` | a new copy; it waits for the ones before it. `there` is `over`, a file that is there is written over, as with none said, or `keep`, it stays as it is |
| `POST <base>` `{from: {disk, dir, names}, to: {disk, dir}, there}` | the same for several names of one folder, a copy each: `{items}`. They are held against the room there is together, and one answer is for all of them |
| `POST <base>/<id>/fit` | the answer to one that `asks`: what fits of it, and of all asked for with it, goes; cancel is the other one. 404 when it asks nothing |
| `POST <base>/<id>/cancel` | the copy stops and its part goes |
| `POST <base>/clear` | what is over is taken off the list |
| `POST <base>/pause` | the copy under way stops where it stands, and no other starts: `{paused}` |
| `POST <base>/resume` | the copies go on: `{paused}` |

`phase` is `waiting`, `asks` (it does not fit, and waits for an answer), `copying`, `retrying` (with
`said` and `wait_s`), `paused`, `ok`, `cancelled` or `error`. A copy given up while nothing else is to come ends the pause, so the
next one asked for starts.

### Room for it

A disk full to its last byte stops whatever else writes there, a database or a log. So a copy is
weighed first, every file of its folder counted, and held against the room there is where it goes,
together with all that was asked for at once: its bytes, less those of the files it writes over,
and its inodes, a file and a folder one each. A file is counted in whole blocks of 4 KB, as disks
give them out, and a folder as one: 20,000 files of 100 bytes take 80 MB. What the copies before it in line still bring to the
same file system counts as taken. When all of it fits it goes, with no word of this.

When it does not, not a byte of it goes. Its copies wait with the phase `asks`, and those behind them
in line go on. `short` says what a person needs to decide: `{copies, bytes_free, inodes_free, bytes,
files, fit_bytes, fit_files, fits, looked_ms}`, how many copies it is about, how much is free, how much all of it needs, and how much of
it fits. The page asks it in a card, on the Files of either machine: `Not enough space on vps1`, and
under it what is needed, what is free and how much of it fits, files and size, with **Copy what
fits** and **Cancel**. Inodes are among them when it is they that run out. The question waits as long as it takes, over a restart too. While a page shows it,
the room is looked at again every three seconds; once there is room for all of it, `fits` is true and
the card offers **Copy all**, and still nothing goes by itself.

What fits is told file by file, in the order they go: one too big is passed over, and those after it
that have room go, until a hundredth of what was free is left. The copy says at its end how many did
not fit, and names the first twenty. On its turn, an hour later maybe, a copy is held against the
room once more, and asks then if it has to.

A disk that cannot say its room (`room` missing, or an agent from before 1.14.0) lets everything go.
An exact copy never asks: whoever makes one looks at the room itself.

### What is there already

A copy writes over the files of its names that are there, and one of them may be the newer: a
report mended on the machine it goes to. So the page asks `<base>/there` first, and only then
for the copy. The answer is made of the two folders as they are at that moment, and of every
folder both have, walked on both disks:

- `files`: how many files would go; null when one of the names is a folder that is not there,
  which is not walked to be counted
- `there`: how many of them find their place taken; `newer` of these were written later there
  than here, and `same` have one size and one date, to two seconds
- `taken`: which of the names asked about are taken themselves, by a file, or by a folder where
  a file would go: with these left out, no copy is made that has nothing to bring
- `names`: the first fifty, the newer ones there first and the same ones last, `[{path, kind,
  size, mtime_ms, from: {size, mtime_ms}, standing}]`, each as it is there and `from` as it is
  here, null for a folder; `standing` is `newer`, `same` or `other`

The bar then asks: `Copy trip to vps2 — 3 of 12 files exist, 1 newer`, with **Skip existing** (the
other 9 go), **Overwrite** (all 12 go) and **Cancel**, and under it the files, each with its size
and its date there, **Existing**, and of the copy, **New**. With all of them there, only the last
two are left to choose from; a folder where a file would go, or a file where a folder would,
is said, and is not offered to be written over. The question stands in the bar until it is
answered, through other folders too, and nothing goes meanwhile. An upload is asked about in the
same way: what the folder holds is its list, and the tree of each folder that the drop has as well.
A folder whose tree cannot be read (a container's disk, more names than one answer holds) is said
to exist, `contents unknown`, and is not offered to be skipped. So a drop that broke off halfway is
finished by dropping it again: what is in already is the same, and **Skip existing** brings the
rest.

A script that asks for a copy is asked nothing: it calls `<base>/there` by itself, or says `keep`.

### Over a restart of the server

With a `store` the list outlives the server. It is read as the queue is made, so a host makes it
when it starts: every copy is there again in its place, what is over too, until the list is
cleared. The one that was under way goes on by itself, as after a dropped link: from the step it
had reached, and in a file from the part its disk says it has. A tar that was on its way goes
again whole. A paused queue stays paused, and the time the server was away is not counted as the
copy's own.

`transfer_store(dir, log)` keeps it in a folder of its own, `0700`, its files `0600`, each
written whole under another name and then renamed:

- `<id>.json`, one copy: what goes where, how far it is, what it left out. It is written after
  every step, before every part of a big file, and when the copy is paused, carried on or over.
- `<id>.walk`, a folder's steps, a JSON object a line. It is as long as the folder has names, so
  it is written once, again only when a tar that failed goes file by file, and taken away when
  the copy is over. It is read when the copy has its turn, and held to what a walk from a disk
  is: one that is cut, or names a path outside the folder, is dropped, and the folder is walked
  and copied from its start.
- `queue.json`, whether the queue is paused.

They hold names and paths, and no secret. A file that is cut or is not what it should be costs
that one copy, which leaves the list, and is said in the log; a server starts whatever they hold.
One that cannot be written stops no copy either.

## Plugging it into a host

The server half, mounted at a base:

    const file_manager_serve = require('../modules/file_manager/server/file_manager_serve');

    // every request under /files goes to the module; the host checks who may ask first
    await file_manager_serve(req, res, {
        disk,                       // the eight calls above
        tail: '/file/a/b.txt',      // the address after the base
        name: 'box',                // a tar of the root folder is saved as box.tar
        log: function (event, fields) {
        },
    });

The page half: the host serves `ui/` and maps it, with Vue, `marked` (its `lib/marked.esm.js`) and a
CodeMirror bundle made from `vendor_src/codemirror.js`, in its import map:

    <link rel="stylesheet" href="/modules/file_manager/file_manager.css">
    <script type="importmap">
    {"imports": {"codemirror": "/vendor/codemirror.mjs", "file_manager/": "/modules/file_manager/", "marked": "/vendor/marked.mjs", "vue": "/vendor/vue.esm-browser.prod.js"}}
    </script>

    import file_manager from 'file_manager/file_manager.js';

    <file-manager base="/files" :theme="theme" :offline="false"/>

| Prop | |
|---|---|
| `base` | where the API is |
| `theme` | `light` or `dark`, for the editor |
| `offline` | true greys out everything that asks the disk |
| `open_base` | where a file opens in a tab of its own, its path appended; `<base>/file` by default |
| `opens_in` | where that is, in the host's words, the tooltip of **Open**: `in a tab` by default. A desktop app that hands the file to another program says `in its own program` |
| `title` | the name of the place, in the question of a copy that does not fit |
| `deletes_to` | where a deleted name goes, in the host's words, in the question before a delete; none by default: **Cannot be undone**. A desktop app that puts it in the trash says `the trash of this computer`: **Moves to the trash of this computer**. It may change while the page is open, from one folder to another |
| `user` | who the files are read and written as, said of a folder that user has no access to |
| `home_title` | what the home button goes to, its tooltip: `Home` by default |
| `start` | the folder shown, or a file, shown ticked in its folder; the disk's starting folder when none. Another one given later is gone to |
| `transfers` | where the host's copies between disks are; without it there is no **Copy…** |
| `disk` | this disk's name among them |
| `targets` | the disks a file may be copied to, its own first: `[{value, label, title, base, online}]`, `title` its plain name, `base` where its own API is, `online` false for one that takes the copy once it is back; **Copy…** opens on the first each time |
| `acts` | what the host does with a file of a kind, beside Download (below); none by default |

It emits `path`, the folder it shows, each time it shows another one, and whether `start` led
there: the host keeps it where a reload finds it and gives it back as `start`. serviceman keeps it
in the address, `/remotes/<name>/files?path=<folder>`, so a reload, Back and a link sent to
somebody come back to it; the folder an address led to takes that address's place in the
history, a file's or none, where any other folder is a step of its own. A `start` that is not
there any more opens the nearest folder on its way that is, and says `Not found`, and one the
disk's user may not open says `No access`.

### A Markdown file, rendered

A Markdown file up to 1 MB opens as it reads, and **Rendered** and **Markdown** beside its name go
between that and its text in the editor; the last one chosen is how the next file opens, kept in
this browser. Edits are drawn before they are saved. A header of `name: value` lines between two
`---` is a small table over the text. A link to another file of the disk opens it here, or shows it
in its folder where it does not open here; one to a heading goes to it, named as GitHub names them;
one to another site opens in a tab. Pictures are told from the file's own folder.

The file may come from anywhere, and the page may do all its owner can. So nothing of the file's
HTML is put on the page: each element is made anew, of a short list of kinds and attributes
(`TAGS`, `RE_ATTRIBUTES` in `ui/markdown_view.js`), without ids, classes, styles or scripts. A tag
that is not among them is its words alone. A picture of another site is a link to it, and is not
fetched: that would tell the site who opened the file.

### A host's own acts on a file

The module knows nothing of what a file is to its host. `acts` names what the host does with a
file of a kind, each `{act, label, title, names, head, refusal}`: a file whose name `names`
matches (a RegExp), or whose first bytes are `head` (text, a byte a character), has a button
`label` when it is ticked alone, first after its name, and on the card a file that is no text
opens to. The first bytes are read once a file is ticked, as a range of `<base>/file`, as many
as the longest `head` needs. A click emits `act`, `{act, path, name, size, mtime_ms}`, and what
it opens is the host's. `refusal`, when one is set, keeps the button greyed, saying why.

serviceman and module-host give it **Browse** on a SQLite file, which the Data module names
(`modules/data_browser/ui/sqlite_file_act.js`): a `.sqlite`, `.sqlite3` or `.db` file, or one
whose first bytes are `SQLite format 3` and a zero. It opens the file's tables and rows, read
by its machine's agent ([A SQLite file](../../docs/databases.md#a-sqlite-file)).

### The folder a copy or a move goes into

**Copy…** and **Move…** ask for a folder, and the folders of the disk it is on stand under
the field, read from that disk's own API:

- A press goes into one, and what is in it is the next to pick from; the first row goes up. A name
  begun marks the first folder it fits, and Enter or Tab finishes it; the arrows mark another.
  Enter with none marked is **Copy** or **Move**, and Esc closes the list, then the question.
- They stand as Files counts them (`shoot 2` before `shoot 10`), those that begin as written
  first. One with a dot before its name shows once the dot is written, and of more than a hundred
  the first hundred, narrowed by writing on.
- The last five folders copied into, on whichever disk, come first, until something is written.
  This browser keeps them.
- Until then the folders beside the one shown stand under those in it, **Beside it, in …**: another
  year, another project, where a thing is most often moved to. A press goes into one.
- What is at the place is said under the bar before anything goes: **New folder**, one that is not
  there and that a copy makes; **Not found** for a move, which makes none; **Not a folder**; that it
  could not be read, and why; **Queued until vps2 is online**, a disk that is away, which takes the
  copy once it is back.

The field is the host's `folder_field.js`, served at its root as `data_table.js` is.

### Files and folders from outside

What the dialogs take, a drop takes, as the rulebook's UIM-04 to UIM-06 ask:

- **Upload files** and **Upload folder** open the dialogs; a folder goes with its inner folders.
- Files or folders dropped anywhere on the file manager are copied into the folder it shows; it
  lights up while they are over it. A folder is read file by file, its inner folders too.
- **Ctrl+V** with files or a folder in the clipboard does what a drop does, anywhere in the tab
  but a field or the editor; a paste of text is left alone.
- A folder's own folders are made when its turn comes, before its files, the deepest of each
  branch as `mkdir -p` does, empty ones included: a container's disk writes a file only into a
  folder that is there. A drop made while another goes waits in line, its folders too.
- Each file goes up under its way from the folder taken (`photos/2024/a.jpg`), A to Z. A name
  the browser cannot read is a failed row in Uploads, the rest still goes.
- A big drop is counted first (**Counting…**, its files and size so far, with Cancel); nothing goes
  before it is. A drop counted within 0.3 s shows no Counting card.
- What is there already is asked about before anything goes, for a drop, a file picked and
  **Copy…** alike ([What is there already](#what-is-there-already)).
- Before anything goes, one file alone too, `<base>/room` says whether the disk has the bytes and
  the inodes for it (a file and a folder are one each). When not, Uploads asks: **Copy what fits**,
  each file that has room, in the order they go, or **Cancel**. A disk that cannot say lets
  everything go. **Copy…** asks the same ([Room for it](#room-for-it)).
- The files taken at once go as one stream, a tar (below), in pieces of about a minute each at
  the speed seen (1 to 64 MB, halved on a 413), since a server cuts a request at five minutes and
  a proxy may refuse a big body. A file over 64 MB, a single file, and every file of a disk that
  takes no tar go one by one: in parts that carry on after a break, or whole up to 1 MB.
- Uploads shows the speed across the copy as a graph, the part done shaded and the speed now a
  dashed line; under it the time left, the files and the size, in and in all, then the file under
  way with its own bar, and the last few files that failed. No list of every file. Every copy is drawn so, by
  one component, `copy_progress`: Uploads, Copy…, and a host's own copies, such as a new
  version of an app sent to its machine or an image coming down, whose files are layers. Copy…
  is drawn as Uploads is: every copy of the disk shown, in line or over, is one copy, its
  files and bytes counted together, with the same Pause, Resume and Cancel, one line for the
  file on its way, and rows for what failed. From two copies up, each has a row under that, in
  the order they go: its name, where it goes when they go to several places, how it stands (its
  bar and percent, `Queued`, `Counting…`, `Done`, or why it failed), how much it
  is, and an **×** of its own that gives up that one alone; of more than six, the ones that
  count, and the rest under **Show all**. A copy asked for deep in a long folder, its panel far
  above, is said by a line that stays in view and leads to the panel. Once a copy is over, an
  **×** in its head takes its card off the page; it deletes nothing. The rows of copies apart,
  nothing in it comes and goes while it runs, so nothing under it moves: between two files the
  last one stays on its line, and the Counting card is shaped as Uploads will be. **Pause** stops
  the stream where it is and Uploads stands still as it was, figures, graph and file alike;
  **Resume** sends what is not in yet, and the time paused is not counted into the rate. A copy
  stopped halfway says so in its head.
- A file of a stream is done when the stream ends whole. A stream cut or still for 30 seconds
  lists the folders of its files: what is there at its size and date is done, the rest goes
  again.
- Once all of a copy is in, its panel is one line over the list, `12 files uploaded` or
  `2 files copied to vps2, backups`, and how much: the graph, the figures and the rows fold into
  it. What one line cannot say keeps its rows and its count: something failed, was left out or
  was stopped, or the copies went to several places.
- A file that lands in the folder shown reads it again, at most once a second and in place: the
  ticks stay. One that lands deeper changes nothing the list shows, and reads nothing.
- A file dropped anywhere else on the page never opens in the tab and loses it.

The host page gives the colours, as `--bg`, `--panel`, `--fg`, `--muted`, `--line`, `--hover`
and `--accent`, and the classes the component shares with the rest of the page: `card`, `chip`,
`primary`, `danger`, `muted`, `bad`, `list-tools`, `list-table`, `meter`. It also stops
`dragstart` on the whole page (Chrome on Wayland can hold a drag, and every click with it). A
host whose page docks a row at the top of what scrolls (serviceman's slim row) says its height
as `--slim-h`, and the bar, stuck while names are ticked, stands under it.

## In serviceman

- `src/main/src/routes/handle_control_request.js` sends `/api/v1/remotes/<name>/fs…`, and
  `<name>.fs.<control host>`, to `file_manager_serve`, after its own refusals: no such machine,
  not connected, an agent too old to read folders
- `src/main/src/helpers/remote_disk.js` is the disk: each call goes to the machine's agent;
  an agent keeps the parts of a file with `agent_file_part_put` and its `stat`, `finish` and
  `remove` calls, and says so as `file_parts`; it measures the room of a folder's disk with
  `agent_fs_room` (statfs), and says so as `fs_room`; it writes a tar with `agent_tar_put`,
  which reads it with this module's `tar_parser`, and says so as `tar_put`
- `/api/v1/transfers` is the copies between machines; a machine is a disk while it is
  connected with an agent that keeps parts. A folder's copy is written through `remote_disk`
  with `root`, the folder the copy makes, which the machine's agent keeps (`fs_root`); to an
  agent from before it no folder is copied, and the copy says how the agent updates
- `src/main/src/helpers/copy_straight_of.js` says whether a copy goes straight: both agents
  do it (`copy_straight`), and the one copied from listens for its peers, on the tailnet. The
  agent copied to asks it there (`agent_copy_fetch`, `agent_copy_ask`), and that one answers
  for what serviceman had it open and nothing else (`agent_peer_copy`, `agent_copy_grant`)
- `src/main/public/serviceman.js` has `remote_files`, the Remote tab, which wraps the component
  and gives it Browse on a SQLite file, greyed on a machine whose agent reads none; a click
  opens the file's page, `/remotes/<name>/files/browse?path=<file>`
- `src/main/public/index.html` loads the css and maps `file_manager/`; the control server
  serves `ui/` at `/modules/file_manager/`
- `bin/vendor` bundles `vendor_src/codemirror.js`
- The copies are kept in `transfers/` of the state dir (`data/`), and `src/main/index.js` makes the
  queue as serviceman starts

## As an app

`app/` is the File Manager as an app folder serviceman runs: one page,
the whole window, over one folder of the machine it runs on,
which it shows as `/` and never leaves. No database: the files are
the folder's own, and what is done is done to them.

    bin/file-manager-zip [out]      data/file-manager.zip by default

The zip holds one folder, `file-manager/`: `bin/run`, and every file
that `app/index.js --files` names, each where it sits in this
repository. Nothing is installed: node, and nothing else.
On serviceman, **New service**, **An app folder**, **A .zip…** takes
it; **New zip…** on its page takes a new version, its `data/` kept.
**A file browser** on **Services** puts the same files on a machine
without a zip, over the folder picked there, which is its `FILES_DIR`
from its **Data** tab ([a file browser](../../docs/config.md#a-file-browser)).

- `PORT`: where it listens, on 127.0.0.1 alone; serviceman gives it,
  and its wall says who may open the page.
- `FILES_DIR`: the folder it shows: absolute, `~/…`,
  or from the app folder; `data/files` by default, made when missing.

The disk is the machine's own, through the ServiceMan agent's code
in the app's process (module-host's `machine_link`, `remote_disk`
with `root`), so a rename, a tar, a file in parts and a watch go as
they go on a machine. `folder_disk` makes the folder `/`: a path
whose `..` climbs out of it is refused there, and the agent refuses
a link that leads out (EACCES). The folder itself is never deleted
or moved. A file opened in a tab is served sandboxed, and a change
asked from another site's page is a 403.

    app/index.js                     the server: PORT, FILES_DIR, --files
    app/src/folder_disk.js           a disk whose / is one folder of another
    app/src/files_app_answer.js      the page, /api/root, /api/files…
    app/src/page_file_by_address.js  every file of the page, by its address
    app/public/                      the page: the component in the whole window

`tests/file_manager_app.test.js` makes the zip, runs it as serviceman
does and asks it over HTTP.

## Tests

    node --test modules/file_manager/tests/*.test.js
