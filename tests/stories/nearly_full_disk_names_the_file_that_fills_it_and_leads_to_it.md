# Nearly full disk names the file that fills it and leads to it

Ida's VPS is nearly full, and she does not know of what. On its **Disks** tab she presses **What
takes the space** and opens the biggest folder, and the biggest in it: among the folders there
stands `app.log`, a log her app has been writing since spring. She clicks it, and **Files** opens
on it. She deletes it and goes back.

## Expected

The tree names the file with its size, among the folders and by its size as they are; the small
files beside it are one row. The click opens `/remotes/vps1/files?path=<the file>`: its folder,
with the file ticked and what can be done with it above. Back on the disk, the tree stands as
she left it, and says that much is gone since the count. **Refresh** counts again: the folders
are smaller by that file.

## Why

What fills a disk is often one file, and the size of a folder does not say which. A person
who has found it wants to do something about it there and then, not to walk to the same folder
once more in another tab. The count is kept for an hour, since a walk of a big disk takes a
minute: what was deleted meanwhile is said, or the tree would name a file that is not there.
