import pair_changed from './pair_changed.js';
import texts_changed from './texts_changed.js';
import token_folders_named from './token_folders_named.js';
import token_level_ticked from './token_level_ticked.js';
import token_sections from './token_sections.js';

// More machines than this are said by how many they are
const NAMED = 3;

// A folder and a label are said in no more letters than this: the bar stands over the page, and is to stay low
const LETTERS = 40;

// What is changed on a token's page and not saved yet, a change each, for the bar that saves them: a section
// by its level, was → now, or, from one choice of rights that is no level to another, by the rights; a folder,
// a machine by its name. What a level takes with it, its folders, is not said twice.
//
//     was, now    the token as its page has it: the fields of token_form
//
//     ['Files Read → Write', 'folder ~/notes added', 'machine vps1 removed']
function token_changes_said(was, now)
{
    const out = token_sections.flatMap(v => section_changed(v, was, now));
    if (['files', 'files_read', 'terminals_fenced'].some(v => now.rights_chosen.includes(v))) {
        out.push(...texts_changed('folder', token_folders_named(was.folders), token_folders_named(now.folders), text_short));
    }
    if (token_level_ticked(token_sections.find(v => (v.value === 'terminals')), now) === 'fenced') {
        out.push(...ticks_changed(was.fence_with, now.fence_with));
    }
    if (was.every || now.every) {
        out.push(...pair_changed('machines', machines_text(was), machines_text(now)));
    }
    else {
        out.push(...texts_changed('machine', was.remotes_chosen, now.remotes_chosen));
    }
    if (was.label !== now.label) {
        out.push(`label ${text_short(was.label)} → ${text_short(now.label) || 'none'}`);
    }
    return out;
}

// A long text without its middle: a path is told by its end as well as by its start
function text_short(text)
{
    const half = LETTERS/2 - 1;
    return (text.length > LETTERS) ? `${text.slice(0, half)}…${text.slice(-half)}` : text;
}

function section_changed(section, was, now)
{
    const level_was = token_level_ticked(section, was);
    const level_now = token_level_ticked(section, now);
    if ((level_was !== null) || (level_now !== null)) {
        return pair_changed(section.label, level_label(section, level_was), level_label(section, level_now));
    }
    const out = texts_changed('right', section.rights.filter(v => was.rights_chosen.includes(v)), section.rights.filter(v => now.rights_chosen.includes(v)));
    if (section.value !== 'apps') {
        return out;
    }
    if (now.rights_chosen.includes('apps') || now.rights_chosen.includes('app_folders')) {
        out.push(...pair_changed('apps', was.apps_own ? 'its own' : 'any', now.apps_own ? 'its own' : 'any'));
    }
    if (now.rights_chosen.includes('versions')) {
        out.push(...versions_changed(was, now));
    }
    return out;
}

function level_label(section, value)
{
    return (value === null) ? 'Some' : section.levels.find(v => (v.value === value)).label;
}

// Which app folders the new versions are of
function versions_changed(was, now)
{
    if (was.services_every || now.services_every) {
        return pair_changed('new versions of', was.services_every ? 'every app' : was.services_chosen.join(', '), now.services_every ? 'every app' : now.services_chosen.join(', '));
    }
    return texts_changed('new versions of', was.services_chosen, now.services_chosen);
}

function ticks_changed(was, now)
{
    return was.filter(v => (now.includes(v) === false)).map(v => `${v} removed`).concat(now.filter(v => (was.includes(v) === false)).map(v => `${v} added`));
}

function machines_text(fields)
{
    if (fields.every) {
        return 'every one';
    }
    return (fields.remotes_chosen.length > NAMED) ? String(fields.remotes_chosen.length) : fields.remotes_chosen.join(', ');
}

export default token_changes_said;
