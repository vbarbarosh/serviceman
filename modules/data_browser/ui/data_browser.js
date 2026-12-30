import data_row from './data_row.js';
import data_row_form from './data_row_form.js';
import data_row_read from './data_row_read.js';
import format_bytes from '../../format_bytes.js';
import format_count from '../../format_count.js';
import is_plain_words from './is_plain_words.js';
import mongo_cell_of from './mongo_cell_of.js';
import mongo_text_of from './mongo_text_of.js';
import page_under from '../../page_under.js';
import sql_cell_of from './sql_cell_of.js';
import sql_key_from_step from './sql_key_from_step.js';
import sql_step_of from './sql_step_of.js';
import sql_text_of from './sql_text_of.js';
import storage_get from '../../storage_get.js';
import storage_set from '../../storage_set.js';
import under_page from '../../under_page.js';

import {markRaw} from 'vue';

// One database's data, for a web page: its collections down the left, and the open one's
// documents as a table or as JSON, a page at a time, found by plain words, in whatever field they
// are, or by a filter typed as the shell types it, in a sort, with the fields asked for, or made by
// a pipeline of stages. A click on a header
// sorts by it. The last queries of each collection are kept in the browser, to run again. ‹ › go
// a page back and on; ‹‹ First and Last ›› beside them where the documents were counted.
// A click on a row goes a level in, to the document's own page (data_row), found again by its
// _id after a reload: whole, as the shell writes it, with Copy, Edit and Delete. + Document opens
// the form of a new one (data_row_form), and Edit the same form a level under the document's
// page; an edit saves the fields it changes alone, and never over another hand's change to them.
// A view's documents and a pipeline's results are read alone.
// A SQL database (PostgreSQL, MySQL, a SQLite file) is the same page in its own words: its
// tables and their rows, a condition after WHERE, an ORDER BY and the columns, and a SELECT of its
// own in Query; a row on its page is its JSON. A PostgreSQL's or a MySQL's row is added, edited
// and deleted as a document is, named by its table's key: a table with none, a view and a SQLite
// file are read alone, and the head says why. The host gives the API under one base
// (data_browser_serve), the colours and its usual classes: card, card-head, primary,
// link, muted, bad, spin; and it keeps what is open under the list, a row or a form, in its
// address and its crumbs (page_under).
//
// Props
//     base        the module's API, as the host mounts it
//     offline     the database's machine is away: nothing to read
//     collection  the collection open, as the address says it; '' for none
//     engine      the database's engine, when the host knows it, so the words are its own from
//                 the first paint; else the API's answer says it
//
// Emits: collection(name), each time one is opened, for the host to keep in its address

// An engine's words, where they differ from another's. A SQL engine's tables and rows stand for
// the collections and documents, a condition for the filter, a SELECT of its own for the
// pipeline; `quote` is how it quotes a name, `schemas` says a name of a table of another schema
// is schema.table, each part quoted on its own, `changes` that its rows are changed here, and
// `bytes` how binary data is written in a row's JSON, as the engine gives it.
const SQL_WORDS = {
    sql: true,
    kinds: 'Tables',
    kind: 'table',
    item: 'row',
    Item: 'Row',
    items: 'rows',
    find_title: 'Words to look for, or a condition; the order and the columns under it',
    aggregate: 'Query',
    aggregate_title: 'A SELECT of your own: joins, GROUP BY, functions…',
    pipeline_word: 'query',
    Pipeline: 'Query',
    filter_label: 'Words, or a condition',
    sort_label: 'Order by',
    fields_label: 'Columns',
    options: 'Order by and columns',
    filter: 'a word, or status = \'active\' AND joined > \'2025-06-01\'',
    sort: 'joined DESC',
    fields: 'name, email',
    sorts_own: 'A query sorts with its own ORDER BY',
    none: 'No table in it yet.',
};
const WORDS = {
    mongodb: {
        sql: false,
        kinds: 'Collections',
        kind: 'collection',
        item: 'document',
        Item: 'Document',
        items: 'documents',
        find_title: 'Words to look for, or a filter; a sort and the fields under it',
        aggregate: 'Aggregate',
        aggregate_title: 'A pipeline of stages: $match, $group, $sort, $lookup…',
        pipeline_word: 'pipeline',
        Pipeline: 'Pipeline',
        filter_label: 'Words, or a filter',
        sort_label: 'Sort',
        fields_label: 'Fields',
        options: 'Sort and fields',
        filter: 'a word, or {status: \'active\', at: {$gt: ISODate(\'2026-01-01\')}}',
        sort: '{at: -1}',
        fields: '{name: 1, status: 1}',
        pipeline: '[{$match: {status: \'active\'}}, {$group: {_id: \'$city\', n: {$sum: 1}}}]',
        sorts_own: 'A pipeline sorts with its own $sort',
        none: 'No collection in it yet: MongoDB makes one at an app\'s first write to it.',
        changes: true,
    },
    postgresql: Object.assign({quote: '"', schemas: true, changes: true, bytes: '"\\\\x00ff"'}, SQL_WORDS),
    mysql: Object.assign({quote: '`', schemas: false, changes: true, bytes: '"0x00FF"'}, SQL_WORDS),
    sqlite: Object.assign({quote: '"', schemas: false, changes: false, bytes: '"0x00ff"'}, SQL_WORDS),
};
// Why a SQL table's rows are read alone, said in its head: a view, a table no key names a row
// of, a SQLite file
const READ_ONLY = {
    view: {text: 'read only: a view', title: 'A view\'s rows are found by its query: they are changed in the tables it reads'},
    keyless: {text: 'read only: no primary key', title: 'A row is changed here by its primary key, or by a unique key of NOT NULL columns, which names one row: this table has neither, so a change could reach another row with the same values'},
    file: {text: 'read only: an app\'s file', title: 'A SQLite file on a machine is its app\'s own data: it is read here, never written under its app'},
};

// The steps under the list that are no row's: the form of a new one, and, under a row's, the form
// it is edited in. A row's own is neither: a SQL key's has a `=` in it, and an _id that is a text
// its quotes
const NEW = 'new';
const EDIT = 'edit';

// The step of a row no key finds again, its place in what was found: row-53, document-3
const RE_PLACE = /^(?:row|document)-\d+(?:-\d+)?$/;

// A key longer than this stays out of the address, which servers take some 16 KB of
const STEP_MOST = 2000;
// A list longer than this gets a box to find a name in
const SEARCH_FROM = 10;
// How many a page shows, and how many queries are kept, in all and shown for one collection
const LIMITS = [20, 50, 100, 200];
const RECENT_KEPT = 50;
const RECENT_SHOWN = 10;
const RECENT_KEY = 'serviceman.data_browser.recent';
const RE_BARE_KEY = /^[A-Za-z_$][\w$]*$/;

const data_browser = {
    template: `
<article class="dbr">
    <aside class="card dbr-side">
        <div class="card-head">
            <h2><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></svg>{{ words.kinds }}<span v-if="(collections !== null)" class="dbr-chip">{{ collections.length }}</span></h2>
            <button type="button" class="link" :disabled="(offline || (collections === null))" title="Read the list again" @click="collections_read">Refresh</button>
        </div>
        <input v-if="((collections !== null) && (collections.length > SEARCH_FROM))" v-model.trim="search" class="dbr-search" type="search" :placeholder="('Find a ' + words.kind)" spellcheck="false" :aria-label="('Find a ' + words.kind)">
        <p v-if="offline" class="muted dbr-say">Its machine is offline: the data is read again when it is back.</p>
        <p v-else-if="(collections_error !== '')" class="bad dbr-say">{{ collections_error }}</p>
        <p v-else-if="(collections === null)" class="muted dbr-say"><span class="spin"/>reading…</p>
        <p v-else-if="(collections.length === 0)" class="muted dbr-say">{{ words.none }}</p>
        <ul v-else class="dbr-list">
            <li v-for="item of collections_shown" :key="item.name">
                <button type="button" :class="{on: (item.name === open)}" :aria-current="((item.name === open) ? 'true' : null)" :title="collection_title(item)" @click="collection_open(item.name)">
                    <span class="dbr-name">{{ item.name }}</span>
                    <span v-if="(item.type === 'view')" class="tag">view</span>
                    <span v-else class="muted dbr-num">{{ count_short(item) }}</span>
                </button>
            </li>
        </ul>
    </aside>
    <section class="card dbr-main">
        <div v-if="(open === '')" class="dbr-pick muted">
            <template v-if="offline">Nothing is read while its machine is away.</template>
            <template v-else-if="((collections !== null) && (collections.length > 0))">Pick a {{ words.kind }} to see its {{ words.items }}.</template>
            <template v-else-if="(collections !== null)">No {{ words.kind }} to open.</template>
        </div>
        <template v-else>
            <div class="card-head">
                <h2 class="dbr-title"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4"/></svg>{{ open }}</h2>
                <span class="muted dbr-facts">{{ open_facts }}</span>
                <button v-if="changeable" type="button" class="dbr-add" :disabled="offline" :title="('Add a ' + words.item + ' to ' + open)" @click="click_add"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>{{ words.Item }}</button>
                <span v-else-if="(read_only !== null)" class="tag dbr-readonly" :title="read_only.title">{{ read_only.text }}</span>
            </div>
            <form class="dbr-find" @submit.prevent="find">
                <div class="dbr-field">
                    <span class="dbr-modes" role="tablist" :aria-label="('How the ' + words.items + ' are found')">
                        <button type="button" role="tab" :aria-selected="((mode === 'find') ? 'true' : 'false')" :class="{on: (mode === 'find')}" :title="words.find_title" @click="mode = 'find'">Find</button>
                        <button type="button" role="tab" :aria-selected="((mode === 'aggregate') ? 'true' : 'false')" :class="{on: (mode === 'aggregate')}" :title="words.aggregate_title" @click="mode = 'aggregate'">{{ words.aggregate }}</button>
                    </span>
                    <span v-if="(mode === 'find')" class="dbr-line">
                        <code v-if="words.sql" class="dbr-keyword" aria-hidden="true">{{ typed_words ? 'HAS' : 'WHERE' }}</code>
                        <input v-model="filter" class="dbr-code" type="text" :placeholder="words.filter" :aria-label="words.filter_label" spellcheck="false" autocomplete="off" autocapitalize="off">
                    </span>
                    <textarea v-else v-model="pipeline" class="dbr-code dbr-pipeline" rows="4" :placeholder="pipeline_placeholder" :aria-label="words.Pipeline" spellcheck="false" autocomplete="off" autocapitalize="off" @keydown.ctrl.enter.prevent="find" @keydown.meta.enter.prevent="find"/>
                </div>
                <div class="dbr-find-acts">
                    <button type="submit" class="primary" :disabled="offline" :title="((mode === 'find') ? '' : ('Ctrl+Enter in the ' + words.pipeline_word + ' runs it too'))">{{ (mode === 'find') ? 'Find' : 'Run' }}</button>
                    <button v-if="asked_any" type="button" @click="reset">Reset</button>
                    <button v-if="(mode === 'find')" type="button" class="link" :aria-expanded="(options ? 'true' : 'false')" @click="options = !options">{{ options ? ('Hide ' + words.options.toLowerCase()) : words.options }}</button>
                    <span v-if="(recent_shown.length > 0)" class="dbr-recent-wrap">
                        <button type="button" class="link" :aria-expanded="(recent_open ? 'true' : 'false')" @click="recent_open = (recent_open === false)">Recent ▾</button>
                        <span v-if="recent_open" class="dbr-recent" role="menu">
                            <button v-for="(item, index) of recent_shown" :key="index" type="button" role="menuitem" :title="recent_title(item)" @click="recent_run(item)"><span class="dbr-recent-mode">{{ (item.mode === 'find') ? 'find' : words.pipeline_word }}</span><code>{{ recent_text(item) }}</code></button>
                        </span>
                    </span>
                </div>
                <template v-if="(options && (mode === 'find'))">
                    <label class="dbr-field">
                        <span>{{ words.sort_label }}</span>
                        <input v-model="sort" class="dbr-code" type="text" :placeholder="words.sort" spellcheck="false" autocomplete="off" autocapitalize="off">
                    </label>
                    <label class="dbr-field">
                        <span>{{ words.fields_label }}</span>
                        <input v-model="fields" class="dbr-code" type="text" :placeholder="words.fields" spellcheck="false" autocomplete="off" autocapitalize="off">
                    </label>
                </template>
            </form>
            <p v-if="(error !== '')" class="bad dbr-error" role="alert">{{ error }}</p>
            <div v-if="(page !== null)" class="dbr-bar">
                <span class="dbr-range" :class="{dim: (error !== '')}"><span v-if="busy" class="spin"/>{{ range_text }}</span>
                <span v-if="page.cut" class="dbr-cut" title="A page carries 4 MB at most">the rest of this page is over 4 MB: Next shows it</span>
                <span class="muted dbr-took" :class="{dim: (error !== '')}">{{ took_text }}</span>
                <span v-if="(said !== '')" class="dbr-said" role="status">{{ said }}</span>
                <span class="seg dbr-view" role="group" aria-label="Shown as">
                    <button type="button" :class="{on: (view === 'table')}" @click="view = 'table'">Table</button>
                    <button type="button" :class="{on: (view === 'json')}" @click="view = 'json'">JSON</button>
                </span>
                <select v-model.number="limit" class="dbr-limit" aria-label="How many a page shows" @change="documents_read(0)">
                    <option v-for="value of LIMITS" :key="value" :value="value">{{ value }} a page</option>
                </select>
                <span class="dbr-pager">
                    <button v-if="(last_skip !== null)" type="button" :disabled="(busy || (page.skip === 0))" aria-label="The first page" @click="click_first">‹‹ First</button>
                    <button type="button" :disabled="(busy || (page.skip === 0))" aria-label="The page before" @click="page_go(-1)">‹</button>
                    <button type="button" :disabled="(busy || (next_skip === null))" aria-label="The next page" @click="page_go(1)">›</button>
                    <button v-if="(last_skip !== null)" type="button" :disabled="(busy || (next_skip === null) || (page.skip >= last_skip))" :title="last_title" aria-label="The last page" @click="click_last">Last ››</button>
                </span>
            </div>
            <p v-else-if="busy" class="muted dbr-say"><span class="spin"/>reading…</p>
            <pre v-if="((page !== null) && (page.items.length > 0) && (view === 'json'))" class="dbr-json dbr-page-json" :class="{dim: (busy || (error !== ''))}">{{ page_text }}</pre>
            <div v-else-if="((page !== null) && (page.items.length > 0))" class="dbr-room" :class="{dim: (busy || (error !== ''))}">
                <table class="dbr-table">
                    <thead>
                        <tr>
                            <th v-for="key of keys" :key="key" :aria-sort="sort_said(key)">
                                <button type="button" :disabled="(asked.mode !== 'find')" :title="((asked.mode === 'find') ? ('Sort by ' + key) : words.sorts_own)" @click="sort_by(key)">{{ key }}<span class="dbr-arrow">{{ sort_arrow(key) }}</span></button>
                            </th>
                        </tr>
                    </thead>
                    <tbody>
                        <tr v-for="(cells, index) of rows" :key="index" tabindex="0" @click="click_row(index)" @keydown.enter.prevent="click_row(index)">
                            <td v-for="cell of cells" :key="cell.key" :class="['dbr-' + cell.kind, {'dbr-hit': cell.hit}]" :title="cell.title"><span>{{ cell.text }}</span></td>
                        </tr>
                    </tbody>
                </table>
            </div>
            <p v-else-if="((page !== null) && (page.skip === 0) && (empty_text !== ''))" class="muted dbr-empty">{{ empty_text }}</p>
        </template>
    </section>
    <data-row v-if="(row !== null)" :base="base" :offline="offline" :collection="collection" :words="words" :row="row" :line="row_line" :note="row_note" :said="said" :changeable="row_changeable" :beside="row_beside" @go="row_go" @edit="click_edit" @deleted="row_deleted"/>
    <under-page v-if="row_changeable" :at="[row.step, EDIT]" name="Edit" :title="('Edit ' + row.name)">
        <data-row-form :key="row.step" :base="base" :collection="collection" :words="words" :title="('Edit ' + row.name)" :id="row.id" @cancel="under_leave" @done="row_saved"/>
    </under-page>
    <under-page v-if="changeable" :at="[NEW]" :name="('New ' + words.item)">
        <data-row-form :base="base" :collection="collection" :words="words" :title="('New ' + words.item)" @cancel="under_leave" @done="row_added"/>
    </under-page>
</article>
`,
    components: {'data-row': data_row, 'data-row-form': data_row_form, 'under-page': under_page},
    emits: ['collection'],
    props: {
        base: {type: String, required: true},
        offline: {type: Boolean, default: false},
        collection: {type: String, default: ''},
        engine: {type: String, default: ''},
    },
    data: function () {
        // about: the database as the API heads it, {engine, database, …}, null until read
        // collections: its collections, null while they are read; open the one shown
        // mode: find or aggregate; filter, sort, fields, pipeline: as typed; asked: what found
        // the page shown, for Reset, its pages, its headers and its rows' Edit: a query refused
        // leaves the page and its ask as they were; is_words is there, true, when its filter was
        // plain words
        // columns: the open SQL table's, all of them, which tell a condition from words
        // page: the documents found, {items, count, skip, limit, took_ms, cut} (a pipeline's
        // with more, whether a next page is there), null before; view: table or json
        // row: the one whose page is open, as row_from_page makes it, null for none and while it
        // is read; row_error: why it was not; placed: the rows opened that no key finds again, by
        // their address (asked_of), kept while this page is; moved: the step of a row whose key
        // was changed on its page, by the address it had
        // said: what the last change did, on the row's page and on the list's until the next query
        // or another row
        // recent: the last queries, of every collection, newest first, as kept in the browser
        return {
            about: null,
            collections: null,
            collections_error: '',
            search: '',
            open: '',
            filter: '',
            sort: '',
            fields: '',
            options: false,
            mode: 'find',
            pipeline: '',
            asked: {mode: 'find', filter: '', sort: '', fields: '', pipeline: ''},
            columns: [],
            view: 'table',
            limit: 50,
            recent: [],
            recent_open: false,
            page: null,
            busy: false,
            error: '',
            row: null,
            row_error: '',
            placed: {},
            moved: {},
            said: '',
            NEW,
            EDIT,
            SEARCH_FROM,
            LIMITS,
        };
    },
    computed: {
        words: function () {
            const engine = (this.engine !== '') ? this.engine : ((this.about === null) ? 'mongodb' : this.about.engine);
            return WORDS[engine] || WORDS.mongodb;
        },
        // A SQL query box left empty reads the open table: it says so
        pipeline_placeholder: function () {
            return this.words.sql ? `SELECT * FROM ${this.name_quoted(this.open)}` : this.words.pipeline;
        },
        collections_shown: function () {
            const query = this.search.toLowerCase();
            return this.collections.filter(v => v.name.toLowerCase().includes(query));
        },
        open_item: function () {
            return (this.collections === null) ? null : (this.collections.find(v => v.name === this.open) || null);
        },
        // Its count, its size and its indexes, as its engine keeps them; a count it estimates
        // said so; a view has none, but a materialized one's
        open_facts: function () {
            const item = this.open_item;
            if ((item === null) || ((item.type === 'view') && (item.count === null))) {
                return (item === null) ? '' : 'a view';
            }
            const facts = [`${(item.type === 'view') ? 'a view · ' : ''}${this.count_long(item)} ${(item.count === 1) ? this.words.item : this.words.items}`];
            if (item.bytes !== null) {
                facts.push(format_bytes(item.bytes));
            }
            if (item.indexes !== null) {
                facts.push(`${item.indexes} ${(item.indexes === 1) ? 'index' : 'indexes'}`);
            }
            return facts.join(' · ');
        },
        // What is typed into Find is plain words, not a condition: said while it is typed
        typed_words: function () {
            return is_plain_words(this.filter, this.columns, this.words.sql);
        },
        // The words the page shown was found by, in small letters; none for a condition's
        asked_words: function () {
            return this.asked.is_words ? this.asked.filter.toLowerCase().split(/\s+/) : [];
        },
        asked_any: function () {
            const typed = [this.filter, this.sort, this.fields, this.pipeline];
            const found = [this.asked.filter, this.asked.sort, this.asked.fields, this.asked.pipeline];
            return typed.concat(found).some(v => v !== '');
        },
        // This collection's last queries, newest first
        recent_shown: function () {
            return this.recent.filter(v => (v.base === this.base) && (v.collection === this.open)).slice(0, RECENT_SHOWN);
        },
        page_text: function () {
            return this.words.sql ? sql_text_of(this.page.items.map(v => this.row_ordered(v)), true) : mongo_text_of(this.page.items, true);
        },
        // The keys of the page's documents, as columns: _id first, then each in the order it
        // is first met; a SQL page's columns, as its engine gave them
        keys: function () {
            if (Array.isArray(this.page.columns)) {
                return this.page.columns;
            }
            const met = [];
            for (const item of this.page.items) {
                for (const key of Object.keys(item)) {
                    if (met.includes(key) === false) {
                        met.push(key);
                    }
                }
            }
            return met.includes('_id') ? ['_id'].concat(met.filter(v => v !== '_id')) : met;
        },
        // The table's cells, a row of them for each document: written once for a page, never
        // again for a click that shows one whole or puts it away
        rows: function () {
            return this.page.items.map(v => this.cells_of(v));
        },
        // How many there are in all: counted, or, for a pipeline's last page, as far as it goes
        count_text: function () {
            if (this.page.count !== null) {
                return this.page.count.toLocaleString('en-US');
            }
            return (this.page.more === false) ? (this.page.skip + this.page.items.length).toLocaleString('en-US') : 'many';
        },
        range_text: function () {
            if (this.page.items.length === 0) {
                return (this.page.skip === 0) ? `0 ${this.words.items}` : `none past ${this.page.skip.toLocaleString('en-US')}`;
            }
            return `${(this.page.skip + 1).toLocaleString('en-US')}–${(this.page.skip + this.page.items.length).toLocaleString('en-US')} of ${this.count_text}`;
        },
        took_text: function () {
            return (typeof this.page.took_ms === 'number') ? `found in ${this.page.took_ms} ms` : '';
        },
        // Where the next page begins; null when this one is the last
        next_skip: function () {
            const next = this.page.skip + this.page.items.length;
            if ((this.page.items.length === 0) || ((this.page.cut === false) && (this.page.items.length < this.page.limit))) {
                return null;
            }
            if (this.page.more !== undefined) {
                return this.page.more ? next : null;
            }
            return ((this.page.count !== null) && (next >= this.page.count)) ? null : next;
        },
        // Where the last page begins, the one that holds the last row at the page size chosen,
        // by the page's count; null with no count, a query's page or a count stopped at 5 s, which
        // has no First and no Last
        last_skip: function () {
            return this.last_skip_of(this.page.count);
        },
        // Last's rows, as the page's range says them: none for a collection with none
        last_title: function () {
            if ((this.last_skip === null) || (this.page.count === 0)) {
                return null;
            }
            return `The last page: ${(this.last_skip + 1).toLocaleString('en-US')}–${this.page.count.toLocaleString('en-US')}`;
        },
        // What an empty page says of the query that found it; nothing under a query refused, whose
        // words are said above it, the page under them being the one before
        empty_text: function () {
            if (this.error !== '') {
                return '';
            }
            if (this.asked.mode === 'aggregate') {
                return this.words.sql ? 'The query gives no row.' : `The pipeline makes no ${this.words.item} of ${this.open}.`;
            }
            if (this.asked.is_words) {
                return `No ${this.words.item} has ${this.asked.filter.split(/\s+/).map(v => `“${v}”`).join(' and ')} in it.`;
            }
            if (this.asked.filter !== '') {
                return `No ${this.words.item} matches the ${this.words.sql ? 'condition' : 'filter'}.`;
            }
            return `${this.open} has no ${this.words.item} yet.`;
        },
        // Its documents can be changed: a collection, not a view; a SQL table's rows when its
        // engine's are changed here and a key names one of them
        changeable: function () {
            if ((this.open_item === null) || (this.open_item.type === 'view') || (this.words.changes === false)) {
                return false;
            }
            return (this.words.sql === false) || (Array.isArray(this.open_item.key) && (this.open_item.key.length > 0));
        },
        // Why a SQL table's rows are read alone; null when they are not, or it is no SQL table
        read_only: function () {
            if ((this.words.sql === false) || (this.open_item === null)) {
                return null;
            }
            if (this.words.changes === false) {
                return READ_ONLY.file;
            }
            if (this.open_item.type === 'view') {
                return READ_ONLY.view;
            }
            return this.changeable ? null : READ_ONLY.keyless;
        },
        // The step of the row the address names; '' on the list, and at the form of a new one
        row_step: function () {
            const step = page_under.at[0];
            return ((step === undefined) || (step === NEW)) ? '' : step;
        },
        row_asked: function () {
            return (this.row_step === '') ? '' : this.asked_of(this.row_step);
        },
        // Where the row open is on the page of the list; -1 when that page has it not
        row_index: function () {
            if ((this.row === null) || (this.page === null) || (this.open !== this.collection)) {
                return -1;
            }
            const {item, step} = this.row;
            return this.page.items.findIndex(v => (v === item) || (this.step_of(this.id_of(v)) === step));
        },
        row_beside: function () {
            const index = this.row_index;
            return (index === -1) ? null : {before: (index > 0), after: (index < (this.page.items.length - 1))};
        },
        // What the row is one of, and its place in what was found
        row_line: function () {
            const place = (this.row_index === -1) ? '' : ` · ${(this.page.skip + this.row_index + 1).toLocaleString('en-US')} of ${this.count_text}`;
            return `${this.row.from}${place}`;
        },
        // The row can be edited and deleted: one of the table's own, named by its key
        row_changeable: function () {
            return this.changeable && (this.row !== null) && (this.row.id !== undefined);
        },
        // Why a row has no Edit when its table's have, shown without its key; and one shown with
        // some of its columns that could not be read whole
        row_note: function () {
            if (this.row_error !== '') {
                return `With the ${this.words.fields_label.toLowerCase()} the list shows alone: ${this.row_error}`;
            }
            if ((this.changeable === false) || (this.row.id !== undefined) || (this.row.from !== this.collection)) {
                return '';
            }
            const key = this.words.sql ? `its key, ${this.open_item.key.join(', ')}` : 'its _id';
            return `Edit and Delete find a ${this.words.item} by ${key}: show it among the ${this.words.fields_label.toLowerCase()} to change this one.`;
        },
        // Why what the address names is not shown, said in its place (under_room); '' while it
        // is, and while it is read
        under_trouble: function () {
            const at = page_under.at;
            const is_form = (at[0] === NEW) || (at[1] === EDIT);
            const shown = (at[0] === NEW) ? this.changeable : ((this.row !== null) && ((at[1] !== EDIT) || this.row_changeable));
            if ((at.length === 0) || shown) {
                return '';
            }
            if (this.offline) {
                return 'Its machine is offline: the data is read again when it is back.';
            }
            if (this.row_error !== '') {
                return this.row_error;
            }
            return (is_form && (this.collections !== null)) ? this.unchanged_said : '';
        },
        // Why the open table's rows get no form
        unchanged_said: function () {
            if (this.open_item === null) {
                return (this.collections_error === '') ? `There is no ${this.words.kind} "${this.open}" here.` : this.collections_error;
            }
            return (this.read_only === null) ? `${this.open} is a view: its ${this.words.items} are changed in the ${this.words.kinds.toLowerCase()} it reads.` : `${this.read_only.title}.`;
        },
    },
    watch: {
        base: function () {
            this.load();
        },
        offline: function (now) {
            if (now === false) {
                this.load();
                if (this.row === null) {
                    this.row_open();
                }
            }
        },
        // The address went back to another collection
        collection: function (name) {
            if (name !== this.open) {
                this.collection_open(name);
            }
        },
        // The row the address names, by a click, by Back and Forward, by a reload or by a link
        row_asked: {
            immediate: true,
            handler: function () {
                this.row_open();
            },
        },
        // The list of tables came after its page of rows: a row opened meanwhile has its key now,
        // and the address it is found by again
        open_item: function () {
            if ((this.row === null) || (this.row.id !== undefined) || (this.row_index === -1)) {
                return;
            }
            const row = this.row_from_page(this.row_index);
            if (row.id !== undefined) {
                this.row_show(row);
            }
        },
        under_trouble: {
            immediate: true,
            handler: function (text) {
                page_under.trouble_say(this, text);
            },
        },
    },
    mounted: function () {
        this.recent_read();
        this.load();
    },
    beforeUnmount: function () {
        page_under.trouble_say(this, '');
    },
    methods: {
        load: function () {
            if (this.offline) {
                return;
            }
            this.about_read();
            this.collections_read();
            if (this.collection !== '') {
                this.collection_open(this.collection);
            }
        },
        about_read: async function () {
            const answer = await fetch(this.base, {cache: 'no-store'}).then(v => v.json()).catch(() => null);
            this.about = ((answer === null) || (answer.engine === undefined)) ? null : answer;
        },
        collections_read: async function () {
            this.collections_error = '';
            try {
                const answer = await fetch(`${this.base}/collections`, {cache: 'no-store'});
                const body = await answer.json();
                if (answer.ok === false) {
                    throw new Error(body.error || `serviceman answered ${answer.status}`);
                }
                this.collections = body.items;
                this.count_keep();
            }
            catch (error) {
                this.collections = [];
                this.collections_error = error.message;
            }
        },
        // The open table's rows as its page counted them, found with no condition: said in the
        // list and the head in place of what its engine estimated, or of none, for a table too big
        // to count with the list. A page found by a condition counts what it finds alone, and a
        // view's is no table's.
        count_keep: function () {
            const item = this.open_item;
            if ((item === null) || (item.type === 'view') || (this.page === null) || (this.page.count === null) || (this.asked.mode !== 'find') || (this.asked.filter !== '')) {
                return;
            }
            item.count = this.page.count;
            item.estimated = false;
        },
        collection_open: function (name) {
            this.open = name;
            this.filter = '';
            this.sort = '';
            this.fields = '';
            this.pipeline = '';
            this.asked = {mode: this.mode, filter: '', sort: '', fields: '', pipeline: ''};
            this.columns = [];
            this.recent_open = false;
            this.page = null;
            this.error = '';
            this.$emit('collection', name);
            if (name !== '') {
                this.documents_read(0);
            }
        },
        // The query as typed, its first page read: it becomes the page's once it is found
        find: function () {
            this.said = '';
            const asked = {mode: this.mode, filter: this.filter.trim(), sort: this.sort.trim(), fields: this.fields.trim(), pipeline: this.pipeline.trim()};
            this.documents_read(0, this.typed_words ? Object.assign(asked, {is_words: true}) : asked);
        },
        reset: function () {
            this.filter = '';
            this.sort = '';
            this.fields = '';
            this.pipeline = '';
            this.find();
        },
        // The query that found a page, kept first among the last ones; one run again moves up,
        // one refused and an empty one are not kept
        recent_keep: function () {
            const asked = this.asked;
            const texts = (asked.mode === 'find') ? [asked.filter, asked.sort, asked.fields] : [asked.pipeline];
            if (texts.every(v => v === '')) {
                return;
            }
            const query = Object.assign({base: this.base, collection: this.open}, asked);
            const same = JSON.stringify(query);
            this.recent = [query].concat(this.recent.filter(v => JSON.stringify(v) !== same)).slice(0, RECENT_KEPT);
            storage_set(RECENT_KEY, JSON.stringify(this.recent));
        },
        recent_read: function () {
            try {
                const kept = JSON.parse(storage_get(RECENT_KEY) || '[]');
                this.recent = Array.isArray(kept) ? kept.filter(v => (v !== null) && (typeof v === 'object') && (typeof v.mode === 'string')) : [];
            }
            catch {
                this.recent = [];
            }
        },
        recent_run: function (query) {
            this.mode = query.mode;
            this.filter = query.filter || '';
            this.sort = query.sort || '';
            this.fields = query.fields || '';
            this.pipeline = query.pipeline || '';
            this.options = (this.sort !== '') || (this.fields !== '');
            this.recent_open = false;
            this.find();
        },
        // A query on one line, for the list of the last ones
        recent_text: function (query) {
            if (query.mode === 'aggregate') {
                return query.pipeline.replace(/\s+/g, ' ');
            }
            const words = this.words;
            const filter = query.is_words ? `has ${query.filter}` : (words.sql ? ((query.filter === '') ? 'all rows' : `WHERE ${query.filter}`) : (query.filter || '{}'));
            const parts = [filter].concat((query.sort === '') ? [] : [`${words.sort_label.toLowerCase()} ${query.sort}`], (query.fields === '') ? [] : [`${words.fields_label.toLowerCase()} ${query.fields}`]);
            return parts.join(' · ').replace(/\s+/g, ' ');
        },
        recent_title: function (query) {
            const words = this.words;
            if (query.mode === 'aggregate') {
                return query.pipeline;
            }
            const filter = query.is_words ? `has ${query.filter}` : (words.sql ? ((query.filter === '') ? 'all rows' : `WHERE ${query.filter}`) : `filter ${query.filter || '{}'}`);
            return [filter, `${words.sort_label.toLowerCase()} ${query.sort || 'as found'}`, `${words.fields_label.toLowerCase()} ${query.fields || 'all'}`].join('\n');
        },
        page_go: function (step) {
            const skip = (step < 0) ? Math.max(0, this.page.skip - this.page.limit) : this.next_skip;
            this.documents_read(skip);
        },
        click_first: function () {
            this.documents_read(0);
        },
        // The last page by the page's count; read again where its own count puts it when rows
        // were added or deleted since (documents_read)
        click_last: function () {
            this.documents_read(this.last_skip, undefined, true);
        },
        // Where the page that holds the last of `count` rows begins, at the page size chosen: 0
        // for none; null when they were not counted
        last_skip_of: function (count) {
            if (typeof count !== 'number') {
                return null;
            }
            return Math.max(0, Math.floor((count - 1)/this.limit)*this.limit);
        },
        // A header clicked: sorted by it, up; again, down; again, as found. Only a find's page has
        // its headers to click, and the click finds again, whatever tab is open since
        sort_by: function (key) {
            const texts = this.sort_texts(key);
            const direction = this.sort_direction(key);
            this.mode = 'find';
            this.sort = '';
            if (direction === null) {
                this.sort = texts.up;
            }
            if (direction === 1) {
                this.sort = texts.down;
            }
            this.find();
        },
        sort_arrow: function (key) {
            const direction = this.sort_direction(key);
            if (direction === null) {
                return '';
            }
            return (direction === 1) ? ' ↑' : ' ↓';
        },
        sort_said: function (key) {
            const direction = this.sort_direction(key);
            if (direction === null) {
                return null;
            }
            return (direction === 1) ? 'ascending' : 'descending';
        },
        // 1 or -1 when the documents are sorted by this key alone, as a header click sorts
        sort_direction: function (key) {
            const texts = this.sort_texts(key);
            if (this.asked.sort === texts.up) {
                return 1;
            }
            return (this.asked.sort === texts.down) ? -1 : null;
        },
        // The sorts a header click types, up and down: `{name: 1}`, or a SQL engine's ORDER BY
        // of the column, its name quoted
        sort_texts: function (key) {
            if (this.words.sql) {
                const name = this.name_quoted(key);
                return {up: `${name} ASC`, down: `${name} DESC`};
            }
            const name = RE_BARE_KEY.test(key) ? key : JSON.stringify(key);
            return {up: `{${name}: 1}`, down: `{${name}: -1}`};
        },
        // A page of the open collection, found as `ask` asks (a find's filter, sort and fields, or
        // a pipeline), or as the page shown was; found, the page and its ask are the ones shown,
        // and refused, those shown stay as they were. A page counted is read again, once, where
        // its own count puts the last page, when it was asked as the last one (`last`) or came
        // back empty past its end: rows were added or deleted since the page before counted
        // them, and the page shows those there are, never none
        documents_read: async function (skip, ask, last) {
            const name = this.open;
            const asked = (ask === undefined) ? this.asked : ask;
            this.busy = true;
            this.error = '';
            try {
                let body = await this.page_fetch(name, asked, skip);
                const end = this.last_skip_of(body.count);
                const past = (skip > 0) && (body.items.length === 0);
                if ((end !== null) && (end !== skip) && ((last === true) || past)) {
                    body = await this.page_fetch(name, asked, end);
                }
                // Another collection opened meanwhile: this answer is not for it. Its documents
                // are only read, never changed in place: kept raw, Vue watches none of their
                // fields, and a page of 4 MB is not made millions of proxies
                if (name === this.open) {
                    this.page = Object.assign(body, {items: markRaw(body.items)});
                    this.asked = asked;
                    if ((((asked.mode === 'aggregate') ? asked.pipeline : asked.fields) === '') && Array.isArray(body.columns) && (body.columns.length > 0)) {
                        this.columns = body.columns;
                    }
                    this.count_keep();
                    if (skip === 0) {
                        this.recent_keep();
                    }
                }
            }
            catch (error) {
                if (name === this.open) {
                    this.error = error.message;
                }
            }
            finally {
                this.busy = false;
            }
        },
        // A page of collection `name` as `asked` finds it, from `skip`, at the page size chosen:
        // the API's answer, or what it refused, thrown
        page_fetch: async function (name, asked, skip) {
            const texts = (asked.mode === 'aggregate') ? {pipeline: asked.pipeline} : {[asked.is_words ? 'words' : 'filter']: asked.filter, sort: asked.sort, fields: asked.fields};
            const query = new URLSearchParams(Object.assign({collection: name}, texts, {skip: String(skip), limit: String(this.limit)}));
            const door = (asked.mode === 'aggregate') ? 'aggregate' : 'documents';
            const answer = await fetch(`${this.base}/${door}?${query}`, {cache: 'no-store'});
            const body = await answer.json();
            if (answer.ok === false) {
                throw new Error(body.error || `serviceman answered ${answer.status}`);
            }
            return body;
        },
        click_add: function () {
            this.said = '';
            page_under.open([NEW], `New ${this.words.item}`);
        },
        // A level in, to the row's own page
        click_row: function (index) {
            const row = this.row_from_page(index);
            this.said = '';
            this.row_at_address(row);
            page_under.back_to([row.step]);
        },
        click_edit: function () {
            this.said = '';
            page_under.open([this.row.step, EDIT], 'Edit');
        },
        under_leave: function () {
            page_under.leave();
        },
        // ‹ ›, the row beside it on the page of the list
        row_go: function (delta) {
            this.said = '';
            this.row_show(this.row_from_page(this.row_index + delta));
        },
        // A row in place of the one open: Back leads from it to the list
        row_show: function (row) {
            this.row_at_address(row);
            page_under.replace([row.step]);
        },
        // The row the address names: one opened and kept, one of the list's page, or one read by
        // its key, as one is that the list shows with some of its columns alone
        row_open: function () {
            this.row_error = '';
            if (this.row_asked === '') {
                this.row = null;
                return;
            }
            const moved = this.moved[this.row_asked];
            if (moved !== undefined) {
                page_under.replace([moved].concat(page_under.at.slice(1)));
                return;
            }
            this.row = this.row_at_hand();
            if ((this.row === null) || (this.row.whole === false)) {
                this.row_read();
            }
        },
        row_at_hand: function () {
            if (this.placed[this.row_asked] !== undefined) {
                return this.placed[this.row_asked];
            }
            if ((this.page === null) || (this.open !== this.collection)) {
                return null;
            }
            const index = this.page.items.findIndex(v => (this.step_of(this.id_of(v)) === this.row_step));
            return (index === -1) ? null : this.row_from_page(index);
        },
        // The row read whole by its key as it is now; one that is not there is said so (page_under)
        row_read: async function () {
            const asked = this.row_asked;
            this.row_error = '';
            try {
                if (this.offline) {
                    return;
                }

                // The words of its engine say how its step is read
                if ((this.engine === '') && (this.about === null)) {
                    await this.about_read();
                }
                const text = this.row_id_text();
                const found = (text === null) ? null : await data_row_read(this.base, this.collection, text);
                if (asked !== this.row_asked) {
                    return;
                }
                if (found === null) {
                    this.row = null;
                    page_under.lost = true;
                    return;
                }
                this.row = markRaw({step: this.row_step, id: found.id, name: this.name_of(found.id, found.item, null), item: found.item, columns: found.columns, whole: true, from: this.collection});
                this.row_keep(this.row);
            }
            catch (error) {
                if (asked === this.row_asked) {
                    this.row_error = error.message;
                }
            }
        },
        // What the row is read by: its key, or the one its step holds, as data_row_read takes it;
        // null for a step that holds none
        row_id_text: function () {
            if (this.row !== null) {
                return this.words.sql ? JSON.stringify(this.row.id) : mongo_text_of(this.row.id, false);
            }
            if (RE_PLACE.test(this.row_step)) {
                throw new Error(`This ${this.words.item} has no key to be found by again after a reload: open it from the list.`);
            }
            if (this.words.sql === false) {
                return this.row_step;
            }
            const key = sql_key_from_step(this.row_step);
            return (key === null) ? null : JSON.stringify(key);
        },
        // A row of the page of the list, as its own page has it: its step in the address, its
        // key, undefined for one with none, what it is called, its values and a SQL row's columns
        // in their order, whether they are all of its table's, and what it is one of
        row_from_page: function (index) {
            const item = this.page.items[index];
            const id = this.id_of(item);
            const place = this.page.skip + index + 1;
            const step = this.step_of(id);
            return markRaw({
                step: (step === null) ? this.place_step(place, item) : step,
                id,
                name: this.name_of(id, item, place),
                item,
                columns: this.words.sql ? this.keys : null,
                whole: (id === undefined) || (this.asked.fields === ''),
                from: (this.asked.mode === 'aggregate') ? `the ${this.words.pipeline_word}'s` : this.open,
            });
        },
        // A row no key finds again is kept as it was shown, for Back and Forward
        row_keep: function (row) {
            if (this.step_of(row.id) === null) {
                this.placed[this.asked_of(row.step)] = row;
            }
        },
        // The row the list has at an address now, whichever had it before
        row_at_address: function (row) {
            this.row_keep(row);
            delete this.moved[this.asked_of(row.step)];
            page_under.name_set([row.step], row.name);
        },
        // The key a row is found by again: a document's _id, or a SQL row's values of its table's
        // key; undefined for one of a view, of a query's or a pipeline's, and one shown without it
        id_of: function (item) {
            if ((this.asked.mode !== 'find') || (this.open_item === null) || (this.open_item.type === 'view')) {
                return undefined;
            }
            if (this.words.sql === false) {
                return item._id;
            }
            const names = Array.isArray(this.open_item.key) ? this.open_item.key : [];
            if ((names.length === 0) || names.some(v => (item[v] === undefined))) {
                return undefined;
            }
            return Object.fromEntries(names.map(v => [v, item[v]]));
        },
        // A key as the address has it; null for one it cannot hold
        step_of: function (id) {
            if (id === undefined) {
                return null;
            }
            const step = this.words.sql ? sql_step_of(id) : mongo_text_of(id, false);
            return ((step === null) || (step.length > STEP_MOST)) ? null : step;
        },
        // The step of a row no key finds again: row-53, or row-53-2 when that is the row of
        // another query, opened before
        place_step: function (place, item) {
            const stem = `${this.words.item}-${place}`;
            let out = stem;
            for (let n = 2; ; ++n) {
                const kept = this.placed[this.asked_of(out)];
                if ((kept === undefined) || (kept.item === item)) {
                    return out;
                }
                out = `${stem}-${n}`;
            }
        },
        // A row's address, its database and its table with it, as one key
        asked_of: function (step) {
            return JSON.stringify([this.base, this.collection, step]);
        },
        // What a row is called: its key, a document's _id though it is a pipeline's, or its place
        name_of: function (id, item, place) {
            if (this.words.sql && (id !== undefined)) {
                return this.key_text(id);
            }
            if ((this.words.sql === false) && (item._id !== undefined)) {
                return mongo_text_of(item._id, false);
            }
            return `${this.words.Item} ${place.toLocaleString('en-US')}`;
        },
        // Deleted on its page: the list takes its place
        row_deleted: function (answer) {
            page_under.leave();
            this.changed(this.change_said('Deleted', answer));
        },
        row_added: function (answer) {
            page_under.leave();
            this.changed(this.change_said('Added', answer));
        },
        // Saved in its form: its page again, with what it holds now, at its new address when its
        // key was changed
        row_saved: async function (answer) {
            const asked = this.row_asked;
            const step = this.step_of(answer.id);
            page_under.leave();
            this.changed(this.change_said('Saved', answer));
            if ((step === null) || (step === this.row_step)) {
                this.row = markRaw(Object.assign({}, this.row, {id: answer.id}));
                this.row_read();
                return;
            }

            // The address goes back to the row's page first, and is changed there
            await this.$nextTick();
            this.moved[asked] = step;
            delete this.moved[this.asked_of(step)];
            this.row_open();
        },
        // What a change did, in a line: the document's _id or the row's key, and the fields or
        // columns an edit saved
        change_said: function (verb, done) {
            const named = this.words.sql ? ((done.id === null) ? `a ${this.words.item}` : this.key_text(done.id)) : mongo_text_of(done.id, false);
            if (verb !== 'Saved') {
                return `${verb} ${named}`;
            }
            if (Array.isArray(done.saved) === false) {
                return `Saved ${named}`;
            }
            return (done.saved.length === 0) ? `Nothing changed in ${named}` : `Saved ${named}: ${done.saved.join(', ')}`;
        },
        // A change made: said under the page, the page and the counts read again
        changed: function (said) {
            this.said = said;
            this.collections_read();
            this.documents_read((this.page === null) ? 0 : this.page.skip);
        },
        // A SQL row's key in a line: each column and its value as the page writes it
        key_text: function (key) {
            return Object.keys(key).map(v => `${v} = ${sql_text_of(key[v], false)}`).join(', ');
        },
        cells_of: function (item) {
            const cell_of = this.words.sql ? sql_cell_of : mongo_cell_of;
            const out = this.keys.map(v => Object.assign({key: v}, cell_of(item[v])));

            // Where in the row the words are
            for (const cell of out) {
                cell.hit = this.asked_words.some(v => cell.text.toLowerCase().includes(v));
            }
            return out;
        },
        // A row with its columns in their order, which its object does not keep for a name
        // that is a number
        row_ordered: function (item) {
            return new Map(this.keys.map(v => [v, item[v]]));
        },
        // A name as the SQL engine quotes it; a PostgreSQL table of another schema than public
        // named schema.table, each quoted
        name_quoted: function (name) {
            const quote = this.words.quote;
            const parts = (this.words.schemas && name.includes('.')) ? [name.slice(0, name.indexOf('.')), name.slice(name.indexOf('.') + 1)] : [name];
            return parts.map(v => `${quote}${v.split(quote).join(quote + quote)}${quote}`).join('.');
        },
        // A collection's count at a glance, ~ before one its engine estimates
        count_short: function (item) {
            if (item.count === null) {
                return '';
            }
            return `${item.estimated ? '~' : ''}${format_count(item.count)}`;
        },
        count_long: function (item) {
            if (item.count === null) {
                return 'many';
            }
            return `${item.estimated ? 'about ' : ''}${item.count.toLocaleString('en-US')}`;
        },
        collection_title: function (item) {
            if ((item.type === 'view') && (item.count === null)) {
                return this.words.sql ? `${item.name}: a view, its rows found by a query` : `${item.name}: a view, its documents found by a pipeline`;
            }
            const count = (item.count === null) ? '' : `${this.count_long(item)} ${(item.count === 1) ? this.words.item : this.words.items}${item.estimated ? ', as its engine estimates them' : ''}`;
            return [item.name, (item.type === 'view') ? 'a view' : '', count, (item.bytes === null) ? '' : format_bytes(item.bytes)].filter(v => v !== '').join(' · ');
        },
    },
};

export default data_browser;
