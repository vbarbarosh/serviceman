const app_files_put = require('./app_files_put');
const fs = require('fs');
const html_escape = require('./html_escape');
const page_tokens = require('./page_tokens');
const path = require('path');
const problems_of_tailnet_cert = require('./problems_of_tailnet_cert');
const service_app_folder = require('./service_app_folder');
const service_is_app = require('./service_is_app');
const service_phase = require('./service_phase');
const theme_switch = require('./theme_switch');

const PAGE_CSS = `
${page_tokens()}
* {
    box-sizing: border-box;
}
body {
    margin: 0;
    padding: 2rem max(1rem, calc((100vw - 64rem)/2));
    background: var(--bg);
    color: var(--fg);
    font: 15px/1.55 ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, sans-serif;
}
h1 {
    margin: 0;
    font-size: 1.4rem;
}
header p, .none {
    margin: .25rem 0 1.25rem;
    color: var(--muted);
}
header p.http-why {
    margin-top: -1rem;
    color: var(--busy);
}
.http-why a {
    color: var(--accent);
}
.cells {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(9.5rem, 1fr));
    gap: .9rem;
    margin: 0;
    padding: 0;
    list-style: none;
}
.cell {
    display: flex;
    flex-direction: column;
    gap: .2rem;
    height: 100%;
    padding: .8rem;
    border: 1px solid var(--line);
    border-radius: 12px;
    background: var(--panel);
    color: inherit;
    text-decoration: none;
    transition: border-color .12s ease, background .12s ease;
}
.cell:hover {
    border-color: var(--accent);
    background: var(--hover);
}
.tile {
    display: grid;
    place-items: center;
    height: 5.5rem;
    margin-bottom: .45rem;
    border-radius: 8px;
    background: hsl(var(--hue) 40% 36%);
    color: #fff;
    font-size: 2rem;
    font-weight: 700;
}
.cell b, .host {
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
}
.host, .state {
    color: var(--muted);
    font-size: 13px;
}
.dot {
    display: inline-block;
    width: .55rem;
    height: .55rem;
    margin-right: .35rem;
    border-radius: 50%;
    background: var(--idle);
}
.dot.running {
    background: var(--run);
}
.dot.starting {
    background: var(--busy);
}
.dot.failed {
    background: var(--bad);
}
.cell.off, .cell.off:hover {
    border-color: var(--line);
    background: var(--panel);
    opacity: .6;
}
.cell.off .tile {
    background: hsl(var(--hue) 10% 36%);
}
.search {
    width: min(26rem, 100%);
    margin: 0 0 1rem;
    padding: .4rem .7rem;
    border: 1px solid var(--line);
    border-radius: 7px;
    background: var(--panel);
    color: var(--fg);
    font: inherit;
}
.search:focus {
    border-color: var(--accent);
    outline: 0;
}
.cells > li.current {
    border-radius: 12px;
    outline: 3px solid var(--accent);
    outline-offset: 2px;
}
#theme {
    position: fixed;
    top: 1rem;
    right: 1rem;
    display: flex;
    padding: .35rem;
    border: 1px solid var(--line);
    border-radius: 7px;
    background: var(--panel);
    color: var(--muted);
    cursor: pointer;
}
`;

// The search Services finds its cards with (src/main/public/apps_search.js), put in the page as it is
const APPS_SEARCH = fs.readFileSync(path.join(__dirname, '..', '..', 'public', 'apps_search.js'), 'utf8');

// The search box at work as navplace's is: what is typed narrows the cells, a letter typed
// anywhere goes to it, ↑ and ↓ move among the cells found, Enter opens the first app of every
// word before the last in a tab of its own and the current cell here, as a click on it does
const SEARCH_JS = `
const input = document.querySelector('.search');
const list = document.querySelector('.cells');
const none = document.querySelector('.none');
const items = Array.from(list.children).map(li => ({name: li.dataset.name, words: JSON.parse(li.dataset.words), address: li.dataset.address, li}));
let found = items;
let tops = [];
let current = 0;
function refresh() {
    const answer = apps_search(items, input.value);
    found = answer.found;
    tops = answer.tops;
    current = 0;
    for (const item of items) {
        item.li.hidden = true;
    }
    for (const item of found) {
        item.li.hidden = false;
        list.appendChild(item.li);
    }
    none.hidden = (found.length > 0);
    mark();
}
function mark() {
    for (const item of items) {
        item.li.classList.toggle('current', (input.value.trim() !== '') && (item === found[current]));
    }
}
function href_of(item) {
    const a = item.li.querySelector('a.cell');
    return (a === null) ? null : a.href;
}
input.addEventListener('input', refresh);
document.addEventListener('keydown', function (event) {
    if (event.isComposing || event.ctrlKey || event.metaKey || event.altKey) {
        return;
    }
    const focused = document.activeElement;
    if ((focused !== input) && (focused !== null) && (focused !== document.body) && (/^(INPUT|TEXTAREA|SELECT|BUTTON|A)$/.test(focused.tagName) || focused.isContentEditable)) {
        return;
    }
    if ((input.value.trim() !== '') && (found.length > 0)) {
        if ((event.key === 'ArrowDown') || (event.key === 'ArrowUp')) {
            event.preventDefault();
            current = Math.max(0, Math.min(found.length - 1, current + ((event.key === 'ArrowDown') ? 1 : -1)));
            mark();
            return;
        }
        if (event.key === 'Enter') {
            event.preventDefault();
            const here = href_of(found[current]);
            const others = tops.slice(0, -1).map(href_of).filter(v => (v !== null) && (v !== here));
            for (const href of new Set(others)) {
                window.open(href, '_blank', 'noopener');
            }
            if (here !== null) {
                location.href = here;
            }
            return;
        }
    }
    if ((event.key.length === 1) && (focused !== input)) {
        input.focus();
    }
});
`;

// A Host and its port: apps.example.com:3000, [fd7a:115c:a1e0::15]:3000
const RE_HOST_PORT = /^(.*?)(:[0-9]+)?$/;

// What a cell says of its app's state, in a visitor's words
const STATE_WORDS = {running: 'running', starting: 'starting', stopping: 'stopping', failed: 'failed', lost: 'its machine went', stopped: 'asleep'};

// A page of apps (apps_page_of): a cell for each, by name, with its state, opening it the way the
// browser that asked reaches it.
//
//     domain   at the apps domain itself: every service whose own address is under it, an app
//              sent to serviceman or anything else published there, on the port the page was
//              asked on, so the page works on serviceman's own door as behind a machine's
//     here     at apps.localhost: every service, at its name on this computer, on the page's port
//     tailnet  at serviceman's tailnet name: every service, an app at its own port on the name
//              typed; one with no port of its own, or one that does not listen, is a cell that
//              says so and opens nothing
//     board    at a board's name, through the door of a machine it is published on: its apps,
//              in its order, each at its name under .localhost on the page's port, which the
//              agent there answers on its loopback (board_rules)
//
//     page     {way, domain}, as apps_page_of gives it, or {way: 'board', board} by its name
//     asked    the Host the visitor asked with, its port too: apps.example.com:3000
function render_apps_page(app, page, asked)
{
    const [, name_asked, port = ''] = RE_HOST_PORT.exec(String(asked || ''));
    const cells = cells_of(app, page, name_asked, port);
    // A board shows its apps in the order they were put on it
    if (page.way !== 'board') {
        cells.sort((a, b) => a.title.localeCompare(b.title));
    }
    const items = cells.map(function (cell) {
        const phase = service_phase(cell.service);
        const tile = `<span class="tile" style="--hue: ${hue_of(cell.service.name)}">${html_escape(Array.from(cell.title)[0].toUpperCase())}</span><b>${html_escape(cell.title)}</b>`;
        const found_by = `data-name="${html_escape(cell.title)}" data-words="${html_escape(JSON.stringify(words_of(cell.service)))}" data-address="${html_escape(cell.address)}"`;
        if (cell.href === null) {
            return `<li ${found_by}><div class="cell off" title="${html_escape(cell.title)} · ${html_escape(cell.why)}">${tile}<span class="host">${html_escape(cell.address)}</span><span class="state"><i class="dot"></i>${html_escape(cell.why)}</span></div></li>`;
        }
        return `<li ${found_by}><a class="cell" href="${html_escape(cell.href)}" title="${html_escape(cell.title)} · ${html_escape(cell.href.slice(2))}">${tile}<span class="host">${html_escape(cell.address)}</span><span class="state"><i class="dot ${html_escape(phase)}"></i>${html_escape(STATE_WORDS[phase] || phase)}</span></a></li>`;
    });
    const none = (page.way === 'domain') ? `No app here yet: one sent to serviceman under ${html_escape(page.domain)} lands here.`
        : (page.way === 'board') ? 'No app on this board yet: one dragged onto it on serviceman\'s Boards page lands here.'
            : 'No app here yet: one dropped on serviceman\'s Services page lands here.';
    const list = (items.length === 0) ? `<p class="none">${none}</p>` : `<input class="search" type="search" placeholder="find an app by its name, kind or address; Enter opens it" spellcheck="false" aria-label="Find an app; Enter opens the first" autofocus>
<p class="none" hidden>No app has that in its name, kind or address.</p>
<ul class="cells">${items.join('')}</ul>
<script type="module">${APPS_SEARCH}
${SEARCH_JS}</script>`;
    const apps = `${cells.length} ${(cells.length === 1) ? 'app' : 'apps'}`;
    const where = {domain: `under ${html_escape(page.domain)}`, here: 'on this computer', tailnet: 'on every device of your tailnet', board: 'on this computer'}[page.way];
    const heading = (page.way === 'board') ? page.board : 'Apps';
    const theme = theme_switch();
    // On the tailnet the apps open at their own ports: over http while it gives no certificate,
    // and the page says why, as Health does; nothing while the owner has that said on the
    // Tailscale page alone ("apps": {"http_said": false})
    const [https_off = null] = ((page.way === 'tailnet') && (app.config.apps.http_said !== false)) ? problems_of_tailnet_cert(app) : [];
    const http_why = (https_off === null) ? '' : `<p class="http-why">They open over http: ${html_escape(https_off.why)}.${(https_off.link === null) ? '' : ` <a href="${html_escape(https_off.link.href)}" target="_blank" rel="noopener">${html_escape(https_off.link.text)} ↗</a>`}</p>`;
    return `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${html_escape(heading)}</title>
<style>${PAGE_CSS}</style>
<script>${theme.stamp}</script>
<header><h1>${html_escape(heading)}</h1><p>${apps} ${where}</p>${http_why}</header>
${list}
${theme.button}
<script>${theme.toggle}</script>
`;
}

// The address of a service on this computer: an app's own name there (app_files_put), any other
// service's .localhost name, or the first it has
function here_of(app, service, hosts)
{
    if (service_is_app(service)) {
        const here = app_files_put.hosts(app, service.name);
        const local = here[here.length - 1];
        const suffix = local.slice(local.indexOf('.'));
        return hosts.find(v => v.split('/')[0].endsWith(suffix)) || hosts[0];
    }
    return hosts.find(v => v.split('/')[0].endsWith('.localhost')) || hosts[0];
}

// The words a cell is found by besides its name, as Services finds its cards: its kind, its own
// name, the machines it is on
function words_of(service)
{
    const kind = (service.type === 'files') ? 'page'
        : (service_app_folder(service) !== null) ? 'app folder'
            : ((service.upstream !== undefined) && (service.upstream !== null) && (service.upstream.socket !== undefined)) ? 'socket'
                : (service.type === 'docker') ? 'docker image' : (service.type === 'shell') ? 'program' : 'already running';
    return [kind, service.name, ...(service.remotes || [])];
}

// The cells of a page: {service, title, address, href, why}, href null for one that opens
// nothing from here, why then saying so
function cells_of(app, page, name_asked, port)
{
    if (page.way === 'board') {
        return board_cells(app, page.board, port);
    }
    const out = [];
    for (const service of app.services) {
        const hosts = service.hosts.filter(v => (v.startsWith('*') === false));
        const title = service.title || service.name;
        if (page.way === 'domain') {
            const host = hosts.map(v => v.split('/')[0]).find(v => v.endsWith(`.${page.domain}`));
            if (host !== undefined) {
                out.push({service, title, address: host, href: `//${host}${port}/`, why: ''});
            }
            continue;
        }
        // Every service with an address: to whoever opens it, an app is an app whatever runs it
        if (hosts.length === 0) {
            continue;
        }
        if (page.way === 'here') {
            const host = here_of(app, service, hosts);
            out.push({service, title, address: host, href: `//${host.split('/')[0]}${port}${path_of(host)}`, why: ''});
            continue;
        }
        const own = app.app_ports_here[service.name];
        if ((own === undefined) || (own.error !== null)) {
            // As its card on Services says it: another program holds it, or it closed
            const why = (own === undefined) ? 'no port of its own' : (/EADDRINUSE/.test(own.error) ? 'its port is taken' : 'its port is closed');
            out.push({service, title, address: (own === undefined) ? 'no port' : `port ${own.port}`, href: null, why});
            continue;
        }
        // The name is the same on every cell, and long: the port is what tells them apart. A port
        // that answers https is opened so, under the name on its certificate.
        const held = app.tailnet_cert;
        const href = (held.context === null) ? `//${name_asked}:${own.port}/` : `https://${held.domain}:${own.port}/`;
        out.push({service, title, address: `port ${own.port}`, href, why: ''});
    }
    return out;
}

// A board's cells, in its order: each app at its own label under .localhost on the port the
// board was asked on; a board taken out since, or an app gone from the config, has none
function board_cells(app, name, port)
{
    const board = app.config.boards.find(v => v.name === name);
    if (board === undefined) {
        return [];
    }
    const out = [];
    for (const service_name of board.apps) {
        const service = app.service_by_name[service_name];
        if (service !== undefined) {
            const host = `${service_name.replace(/_/g, '-')}.localhost`;
            out.push({service, title: service.title || service.name, address: host, href: `//${host}${port}/`, why: ''});
        }
    }
    return out;
}

// The path a host of a service names, tools.example.com/pdf: /pdf, and / for none
function path_of(host)
{
    const at = host.indexOf('/');
    return (at === -1) ? '/' : host.slice(at);
}

// Each app its own colour, the same on every visit
function hue_of(name)
{
    let out = 0;
    for (const char of name) {
        out = ((out*31) + char.codePointAt(0)) % 360;
    }
    return out;
}

module.exports = render_apps_page;
