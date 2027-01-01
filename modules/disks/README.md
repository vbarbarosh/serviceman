# disks

The disks of one machine, for a web page: every filesystem it has mounted, the room each has
and the files it may still hold, side by side, since a disk out of inodes refuses new files with
space to spare. A bar turns amber at three quarters and red at nine tenths. The disks come
first; tmpfs, overlay and loop mounts show on a chip. A device mounted in several places names
them all, and an encrypted one says so.

It has two halves and knows nothing of where the machine is. The page half is a Vue component
that talks to an HTTP API under one base URL. The server half is that API, as one request
handler that asks the host to **read** the list. The host gives the read, mounts the handler at
the base, and decides who may ask.

serviceman is the first host: its Disks tab of a machine is this component, and the read is `df`
run over there by the machine's agent. **Disk usage**, on the list, and **Usage**, on a disk's row,
counts that disk's folders and shows them biggest first, each with its share; a click on a folder
opens the folders inside it, from the same count: the machine keeps what its one walk found in
every folder, for an hour after it was last asked for, and **Refresh** walks the disk anew. Above them it says what the count cannot see: the
folders the agent could not read, files deleted but still held open, the space in no folder
counted, and what docker and the system journal keep. A machine's Overview leads there from its Disk card.

What fills a disk is often one file, so the biggest files of a folder stand among its folders by
name, the smaller ones as one row, and in a host that has Files a row leads there: a file to its
folder with the file ticked, a folder by the mark at the end of its row. The tree is as it was
left when it is come back to, and what was deleted meanwhile is said to be gone since the count.

## Layout

    server/disks_serve.js         the HTTP API, given read()
    server/disks_manifest.js      its kinds of items and the commands on them
    ui/disks.js                   the component
    ui/disk_usage.js              what takes the space on one disk, on that disk's page
    ui/disks.css                  the component's rules
    tests/disks_serve.test.js     the API over a fake read
    tests/disk_usage_page.test.js the rows of what takes the space, and where they lead

## The API

What it holds and does is written down in `server/disks_manifest.js`, for a host to route,
give rights and show by: its kinds of items and the commands on them, in
[the shape every module has](../../README.md#modules).

Under the base the host mounts it at — serviceman's is `/api/v1/remotes/<name>/disks`.

| Door | What it does |
|---|---|
| `GET <base>` | what the host's `read()` answers, below |
| `GET <base>/usage?path=/var&extras=1&again=1` | what takes the space in one folder: the host's `usage({path, extras, kept})`, `kept` unless `again=1` |
| `GET <base>/usage/progress?path=/var` | how a count of that folder goes while it runs: the host's `usage_progress({path})` |

    {at, commands: ['df -PkT', 'df -PiT'],
     items: [{device, type, mounts, disk, total, used, free, inodes_total, inodes_used,
              inodes_free, encrypted, key_of}]}

- `mounts` is every place the device is mounted at, the first one its own; `disk` is false for
  tmpfs, overlay and loop mounts, which the list hides until asked.
- `total`, `used`, `free` are bytes; the inodes are `null` where the filesystem does not count
  them.
- `key_of` names the pool whose key this small volume holds (Ubuntu's encrypted ZFS), or null.
- `usage` answers `{path, total, files, folders: [{path, size}], unread: [path], took_ms, age_ms,
  type, parts: [{path, size}], deleted, extras, files_named: [{name, size, links}], files_rest:
  {count, size}, files_gone, gone, locked: [path]}`: the folders in that folder with their sizes,
  biggest first, counted on its own disk alone (`du -x` over there), `files` what lies in the
  folder itself, `unread` the folders that could not be read, whose size is then in no folder;
  `rooted` is true when the machine counted it as root, which reads every folder. `type` is
  the filesystem's, `parts` the places in the folder where the same disk is mounted again on
  its own (a btrfs subvolume), counted apart and added in. `deleted` is `{size, programs: [{pid,
  name, size}]}`, files deleted but still open on that disk, for a folder a disk is mounted at
  (`null` for any other, and absent from an older agent). With `extras=1`, `extras` is
  `{docker: [{what, size}], docker_root, docker_driver, journal}`, what docker and the journal
  say they keep, the folder docker keeps it in and how, `null` where they cannot say. With
  `kept`, a count the machine keeps will do, of the folder or of one above it on the same disk,
  and `age_ms` says how long ago it was made (0 while it runs); a folder below 16 MiB is kept
  as its size alone, and counted on its own when asked. Without, it is counted now.
- The files lying in the folder are read as it is answered: `files_named` those that take a
  hundredth of the folder or more, biggest first, with how many names each has (a file of
  several is counted once), and `files_rest` the smaller ones together. `files_gone` is the room of
  those that were counted and are there no more, `gone` true when the folder itself is not.
  Both lists are `null` where the files cannot be read, and an older agent says none of these: the
  tree then has one row for the files, of the size counted. `locked` are the folders the agent's
  own user may not open, which root counted: Files, which works as that user, is not led to
  from them.
- `usage_progress` answers `{path, counting, took_ms, folders: [{path, size}], waiting,
  waiting_shown: [path]}`: the folders counted so far, biggest first, how many are still to
  come and the first of them by name. `counting` is false when no count of that folder runs. Only names and sizes: nothing is read out of a file. A path that is not from
  the root is a 400.
- **Refusals:** a read that throws is a 502 with its message, or the status the error carries;
  any other door or method is a 404.

## Plugging it into a host

    const disks_serve = require('../modules/disks/server/disks_serve');

    await disks_serve(req, res, {
        read: () => ask_the_machine('disk_list'),   // -> {at, items, commands}
        tail: '',                                    // the address after the base
    });

The page half: the host serves `ui/` and maps it in its import map:

    <link rel="stylesheet" href="/modules/disks/disks.css">
    {"imports": {"disks/": "/modules/disks/", "vue": "/vendor/vue.esm-browser.prod.js"}}

    import disks from 'disks/disks.js';

    <disks base="/disks" :offline="false" :connected_at="1761164000000" :files_at="files_at" @folder="files_open"/>

`files_at` is for a host that has the machine's files beside its disks: a function from the path
of a folder or a file to the address it is shown at. `folder` is emitted with that path when a
row is clicked, for the host to go there without loading its page anew. Without `files_at` the
files are named all the same, and no row leads anywhere.

`connected_at` changes each time the machine dials back in, and a read that failed while it was
away is read again then. `offline` greys Refresh.

The host page gives the colours and the classes the component shares with it: `list-tools`,
`list-right`, `chip`, `meter` (with `filling` and `full`), `tag`, `muted`, `bad`; its list is
the page's `items_view.js`, imported from beside it, which draws the columns the manifest names
(see [the shape every module has](../../README.md#modules)) and each disk's own page, where what
takes its space is counted.

## In serviceman

- `src/main/src/routes/handle_control_request.js` sends `/api/v1/remotes/<name>/disks…` to
  `disks_serve`, after its own refusals: no such machine, not connected, an agent from before
  the disk list; its `read()` is the agent's `disk_list`
- the agent's `disk_list` (`src/agent/src/agent_disk_list.js`) runs `df -PkT` and `df -PiT` as
  the agent's own user; a df that cannot count inodes still gives the room
- what takes the space is the agent's `disk_usage` (`src/agent/src/agent_disk_usage.js`), and the
  files by name are read in `src/agent/src/agent_disk_files.js`, by its root half where its own
  user may not open the folder
- `src/main/public/remote_disks.js` is the Disks tab, which wraps the component and says why
  there is no list for a machine not seen yet or an agent older than it; its `files_at` is
  `/remotes/<name>/files?path=<path>`

## Tests

    node --test modules/disks/tests/*.test.js tests/agent_disk*.test.js
