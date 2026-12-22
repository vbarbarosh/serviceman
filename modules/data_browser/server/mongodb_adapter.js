const changed_said_of = require('./changed_said_of');
const ejson_from_text = require('./ejson_from_text');
const row_changes_of = require('./row_changes_of');

// How long a page of documents may take to be found, and to be counted, before MongoDB stops it
const FIND_MS = 20000;
const COUNT_MS = 5000;
// What a page of documents carries at most: the rest of the page is left out, and it says so
const PAGE_BYTES = 4*1024*1024;
// The line of mongosh's output that is the answer: what else it prints (a warning) is not
const ANSWER = 'serviceman-answer ';

// What the script begins with: the ask as data, and how an answer is printed. A document's
// values go out as relaxed Extended JSON, a 64-bit number past what a double holds whole as
// {$numberLong} with its digits, which relaxed JSON would round.
const PRELUDE = [
    'function exact(value) {',
    '    if ((value === null) || (typeof value !== \'object\') || (value instanceof Date) || (value instanceof RegExp)) {',
    '        return value;',
    '    }',
    '    if (value._bsontype === \'Long\') {',
    '        const number = value.toNumber();',
    '        return Number.isSafeInteger(number) ? number : {$numberLong: value.toString()};',
    '    }',
    '    if (value._bsontype !== undefined) {',
    '        return value;',
    '    }',
    '    if (Array.isArray(value)) {',
    '        return value.map(exact);',
    '    }',
    '    const out = {};',
    '    for (const key of Object.keys(value)) {',
    '        out[key] = exact(value[key]);',
    '    }',
    '    return out;',
    '}',
    'function answer_print(work) {',
    '    let out;',
    '    try {',
    '        out = {ok: work()};',
    '    }',
    '    catch (error) {',
    '        out = {error: String(error.message || error), code: error.codeName || null};',
    '    }',
    `    print(${JSON.stringify(ANSWER)} + EJSON.stringify(out, {relaxed: true}));`,
    '}',
    'function collection_of(name) {',
    '    if (db.getCollectionNames().includes(name) === false) {',
    '        throw new Error(`no collection called ${name} in ${db.getName()}`);',
    '    }',
    '    return db.getCollection(name);',
    '}',
];

// The database's collections, its views and time series among them, each with its count, its
// size and its indexes as MongoDB keeps them; system.* left out
const COLLECTIONS = [
    'answer_print(function () {',
    '    const infos = db.getCollectionInfos({}, {nameOnly: false, authorizedCollections: true});',
    '    return infos.filter(v => v.name.startsWith(\'system.\') === false).map(function (info) {',
    '        const out = {name: info.name, type: info.type, count: null, bytes: null, storage_bytes: null, index_bytes: null, indexes: null};',
    '        if (info.type === \'view\') {',
    '            return out;',
    '        }',
    '        try {',
    '            const stats = db.getCollection(info.name).aggregate([{$collStats: {storageStats: {}}}]).toArray()[0].storageStats;',
    '            Object.assign(out, {count: stats.count, bytes: stats.size, storage_bytes: stats.storageSize, index_bytes: stats.totalIndexSize, indexes: stats.nindexes});',
    '        }',
    '        catch {',
    '            out.count = db.getCollection(info.name).estimatedDocumentCount();',
    '        }',
    '        return out;',
    '    }).sort((a, b) => (a.name < b.name) ? -1 : 1);',
    '});',
];

// A page of a collection's documents: those its filter finds, in its sort, with its fields,
// past `skip`; then how many the filter finds in all, null when counting them takes too long
const DOCUMENTS = [
    'answer_print(function () {',
    '    const collection = collection_of(ask.collection);',
    '    const filter = EJSON.parse(ask.filter, {relaxed: false});',
    '    const began = Date.now();',
    '    const cursor = collection.find(filter, EJSON.parse(ask.fields, {relaxed: false}), {promoteLongs: false}).sort(EJSON.parse(ask.sort, {relaxed: false})).skip(ask.skip).limit(ask.limit).maxTimeMS(ask.find_ms);',
    '    const items = [];',
    '    let bytes = 0;',
    '    let cut = false;',
    '    while (cursor.hasNext()) {',
    '        const item = exact(cursor.next());',
    '        bytes += EJSON.stringify(item, {relaxed: true}).length;',
    '        if ((bytes > ask.page_bytes) && (items.length > 0)) {',
    '            cut = true;',
    '            break;',
    '        }',
    '        items.push(item);',
    '    }',
    '    const took_ms = Date.now() - began;',
    '    let count = null;',
    '    try {',
    '        count = (Object.keys(filter).length === 0) ? collection.estimatedDocumentCount() : collection.countDocuments(filter, {maxTimeMS: ask.count_ms});',
    '    }',
    '    catch {',
    '        count = null;',
    '    }',
    '    return {items, count, took_ms, cut};',
    '});',
];

// A page of what a pipeline makes of one collection: its stages, then the page's own skip and
// one past its limit, which says whether a next page is there; a pipeline's results are not
// counted, that would run it whole a second time
const AGGREGATE = [
    'answer_print(function () {',
    '    const collection = collection_of(ask.collection);',
    '    const pipeline = EJSON.parse(ask.pipeline, {relaxed: false}).concat([{$skip: ask.skip}, {$limit: ask.limit + 1}]);',
    '    const began = Date.now();',
    '    const cursor = collection.aggregate(pipeline, {maxTimeMS: ask.find_ms, promoteLongs: false});',
    '    const items = [];',
    '    let bytes = 0;',
    '    let cut = false;',
    '    while (cursor.hasNext() && (items.length < ask.limit)) {',
    '        const item = exact(cursor.next());',
    '        bytes += EJSON.stringify(item, {relaxed: true}).length;',
    '        if ((bytes > ask.page_bytes) && (items.length > 0)) {',
    '            cut = true;',
    '            break;',
    '        }',
    '        items.push(item);',
    '    }',
    '    const more = cut || cursor.hasNext();',
    '    return {items, count: null, more, took_ms: Date.now() - began, cut};',
    '});',
];
// The stages that write: a pipeline is read here, and a change is made by its own buttons
const WRITING_STAGES = ['$out', '$merge'];

// The document of an _id, whole, null when it is not there. $eq takes the _id as the value it is,
// whatever is in it: one that reads {$ne: null} finds the document of that very _id, not any other
const DOCUMENT = [
    'answer_print(function () {',
    '    const id = EJSON.parse(ask.id, {relaxed: false});',
    '    const found = collection_of(ask.collection).findOne({_id: {$eq: id}}, {}, {promoteLongs: false, maxTimeMS: ask.find_ms});',
    '    return {item: (found === null) ? null : exact(found)};',
    '});',
];

// A document added to a collection: answers its _id, MongoDB's own when it had none
const INSERT = [
    'answer_print(function () {',
    '    const done = collection_of(ask.collection).insertOne(EJSON.parse(ask.document, {relaxed: false}));',
    '    return {id: exact(done.insertedId)};',
    '});',
];
// A document put in place of the one of its _id: one whose _id is not there any more is said
// so, and one that names another _id MongoDB refuses, an _id being for good
const REPLACE = [
    'answer_print(function () {',
    '    const id = EJSON.parse(ask.id, {relaxed: false});',
    '    const done = collection_of(ask.collection).replaceOne({_id: id}, EJSON.parse(ask.document, {relaxed: false}));',
    '    if (done.matchedCount === 0) {',
    '        throw new Error(\'it is not there any more: deleted since the page was read\');',
    '    }',
    '    return {id: exact(id)};',
    '});',
];
// A document edited, saved against what it held when the page read it: the top-level fields the
// edit changes (set), adds or leaves out (unset) alone, each compared first with what it held
// then, as the page reads a value (relaxed Extended JSON: NumberDecimal('10.50') is not 10.5,
// and a double 10 is the 10 the page showed), and the update held to what each holds now, by
// value and by type, so a change in the instant between is caught too. One another hand changed
// is said, the document as it is now, and nothing is saved over it; another hand's change to
// other fields stays. The fields are set and unset by name ($setField, $unsetField), each value
// a $literal, so a name with a dot or a $ is a field, and a value '$x' is text.
const REPLACE_CHANGED = [
    'function value_text(value) {',
    '    return (value === undefined) ? \'missing\' : EJSON.stringify(exact(value), {relaxed: true});',
    '}',
    'function field_of(name) {',
    '    return {$getField: {field: {$literal: name}, input: \'$$ROOT\'}};',
    '}',
    'answer_print(function () {',
    '    const collection = collection_of(ask.collection);',
    '    const id = EJSON.parse(ask.id, {relaxed: false});',
    '    const set = EJSON.parse(ask.set, {relaxed: false});',
    '    const was = EJSON.parse(ask.was, {relaxed: false});',
    '    const names = Object.keys(set).concat(ask.unset);',
    '    const options = {promoteValues: false, promoteLongs: false};',
    '    const current = collection.findOne({_id: id}, {}, options);',
    '    if (current === null) {',
    '        throw new Error(\'it is not there any more: deleted since the page was read\');',
    '    }',
    '    const changed = names.filter(v => value_text(current[v]) !== value_text(was[v]));',
    '    if (changed.length > 0) {',
    '        return {changed, item: exact(current)};',
    '    }',
    '    if (names.length === 0) {',
    '        return {id: exact(id), saved: []};',
    '    }',
    '    const held = names.map(function (name) {',
    '        if (current[name] === undefined) {',
    '            return {$eq: [{$type: field_of(name)}, \'missing\']};',
    '        }',
    '        return {$and: [{$eq: [field_of(name), {$literal: current[name]}]}, {$eq: [{$type: field_of(name)}, {$type: {$literal: current[name]}}]}]};',
    '    });',
    '    let replaced = \'$$ROOT\';',
    '    for (const name of Object.keys(set)) {',
    '        replaced = {$setField: {field: {$literal: name}, input: replaced, value: {$literal: set[name]}}};',
    '    }',
    '    for (const name of ask.unset) {',
    '        replaced = {$unsetField: {field: {$literal: name}, input: replaced}};',
    '    }',
    '    const done = collection.updateOne({_id: id, $expr: {$and: held}}, [{$replaceWith: replaced}]);',
    '    if (done.matchedCount === 0) {',
    '        const now = collection.findOne({_id: id}, {}, options);',
    '        if (now === null) {',
    '            throw new Error(\'it is not there any more: deleted since the page was read\');',
    '        }',
    '        const moved = names.filter(v => value_text(now[v]) !== value_text(current[v]));',
    '        return {changed: (moved.length === 0) ? names : moved, item: exact(now)};',
    '    }',
    '    return {id: exact(id), saved: names};',
    '});',
];
// The document of an _id deleted
const REMOVE = [
    'answer_print(function () {',
    '    const id = EJSON.parse(ask.id, {relaxed: false});',
    '    const done = collection_of(ask.collection).deleteOne({_id: id});',
    '    if (done.deletedCount === 0) {',
    '        throw new Error(\'it is not there any more: deleted since the page was read\');',
    '    }',
    '    return {id: exact(id)};',
    '});',
];

// MongoDB, for the data browser: each ask a mongosh script that `run(script)` runs in the
// database, signed in as its own user, and answers with what it printed. The ask goes in as
// data: a filter, a sort and the fields are read by ejson_from_text and parsed by EJSON.parse
// there, so what a person types is never run as code.
//
//     adapter = mongodb_adapter(v => database_script(connect, server, 'orders', v))
//     await adapter.collections()   // [{name, type, count, bytes, storage_bytes, index_bytes, indexes}]
//     await adapter.documents({collection: 'items', filter: "{status: 'active'}", sort: '', fields: '', skip: 0, limit: 50})
//                                   // {items, count, took_ms, cut}
//     await adapter.aggregate({collection: 'items', pipeline: "[{$group: {_id: '$city', n: {$sum: 1}}}]", skip: 0, limit: 50})
//                                   // {items, count: null, more, took_ms, cut}
//     await adapter.document({collection: 'items', id: {$oid: '6b08…'}})                       // {item}
//     adapter.id_from_text("ObjectId('6b08…')")                                                // {$oid: '6b08…'}
//     await adapter.insert({collection: 'items', document: "{name: 'a'}"})                    // {id}
//     await adapter.replace({collection: 'items', id: {$oid: '6b08…'}, document: "{name: 'b'}"})   // {id}
//     await adapter.replace({collection: 'items', id: {$oid: '6b08…'}, document: "{…}", was: "{…}"})
//                                   // {id, saved}: the fields changed since `was` alone; 409 when
//                                   // another hand changed one of them
//     await adapter.remove({collection: 'items', id: {$oid: '6b08…'}})                         // {id}
function mongodb_adapter(run)
{
    return {
        engine: 'mongodb',
        collections: function () {
            return answer_read(run, COLLECTIONS, {});
        },
        documents: async function (ask) {
            const json = {
                collection: ask.collection,
                filter: JSON.stringify(text_read(ask.filter, 'filter')),
                sort: JSON.stringify(text_read(ask.sort, 'sort')),
                fields: JSON.stringify(text_read(ask.fields, 'fields')),
                skip: ask.skip,
                limit: ask.limit,
                find_ms: FIND_MS,
                count_ms: COUNT_MS,
                page_bytes: PAGE_BYTES,
            };
            return answer_read(run, DOCUMENTS, json);
        },
        aggregate: async function (ask) {
            const json = {
                collection: ask.collection,
                pipeline: JSON.stringify(pipeline_read(ask.pipeline)),
                skip: ask.skip,
                limit: ask.limit,
                find_ms: FIND_MS,
                page_bytes: PAGE_BYTES,
            };
            return answer_read(run, AGGREGATE, json);
        },
        document: function (ask) {
            return answer_read(run, DOCUMENT, {collection: ask.collection, id: JSON.stringify(ask.id), find_ms: FIND_MS});
        },
        // An _id as the shell writes it, which is how the page's address has it
        id_from_text: function (text) {
            return value_read(text, '_id');
        },
        insert: async function (ask) {
            return answer_read(run, INSERT, {collection: ask.collection, document: JSON.stringify(text_read(ask.document, 'document'))});
        },
        replace: async function (ask) {
            if (ask.was === undefined) {
                return answer_read(run, REPLACE, {collection: ask.collection, id: JSON.stringify(ask.id), document: JSON.stringify(text_read(ask.document, 'document'))});
            }
            const document = text_read(ask.document, 'document');
            const was = text_read(ask.was, 'document as it was read');
            const set = row_changes_of(was, document);
            const unset = Object.keys(was).filter(v => Object.hasOwn(document, v) === false);
            const held = {};
            for (const name of Object.keys(set).concat(unset).filter(v => Object.hasOwn(was, v))) {
                held[name] = was[name];
            }
            const json = {collection: ask.collection, id: JSON.stringify(ask.id), set: JSON.stringify(set), unset, was: JSON.stringify(held)};
            const done = await answer_read(run, REPLACE_CHANGED, json);
            if (done.changed !== undefined) {
                throw Object.assign(new Error(changed_said_of(done.changed, done.item)), {status: 409, changed: done.changed, item: done.item});
            }
            return done;
        },
        remove: async function (ask) {
            return answer_read(run, REMOVE, {collection: ask.collection, id: JSON.stringify(ask.id)});
        },
    };
}

// A pipeline as typed: a list of stages, each a document of one stage, none that writes
function pipeline_read(text)
{
    const out = value_read((String(text).trim() === '') ? '[]' : text, 'pipeline');
    if (Array.isArray(out) === false) {
        throw Object.assign(new Error('the pipeline is a list of stages in brackets, [{$match: {…}}, {$group: {…}}]'), {status: 400});
    }
    for (const [i, stage] of out.entries()) {
        if ((stage === null) || (typeof stage !== 'object') || Array.isArray(stage) || (Object.keys(stage).length !== 1)) {
            throw Object.assign(new Error(`the pipeline's stage ${i + 1} is a document of one stage, {$match: {…}}`), {status: 400});
        }
        const name = Object.keys(stage)[0];
        if (WRITING_STAGES.includes(name)) {
            throw Object.assign(new Error(`the pipeline's ${name} writes into the database: it is read here, and its documents are changed by their own buttons`), {status: 400});
        }
    }
    return out;
}

// The script run, and its answer: what it found, or what MongoDB refused, as a refusal of the
// ask (400); a script that printed no answer did not reach the database (502)
async function answer_read(run, lines, ask)
{
    const script = [`const ask = ${JSON.stringify(ask)};`].concat(PRELUDE, lines, ['']).join('\n');
    const printed = await run(script);
    const line = printed.split('\n').find(v => v.startsWith(ANSWER));
    if (line === undefined) {
        throw Object.assign(new Error(`mongosh printed no answer: ${printed.trim().slice(0, 300) || 'nothing'}`), {status: 502});
    }
    const answer = JSON.parse(line.slice(ANSWER.length));
    if (answer.error !== undefined) {
        throw Object.assign(new Error(said_of(answer)), {status: 400});
    }
    return answer.ok;
}

// What MongoDB said, in words for the page
function said_of(answer)
{
    if (answer.code === 'MaxTimeMSExpired') {
        return `it took longer than ${FIND_MS/1000} s, and MongoDB stopped it: an index on what it filters or sorts by makes it quick`;
    }
    return answer.error;
}

// A value as typed, read as data; what is wrong with it says which
function value_read(text, what)
{
    try {
        return ejson_from_text(text);
    }
    catch (error) {
        throw Object.assign(new Error(`the ${what}: ${error.message}`), {status: 400});
    }
}

// A filter, a sort or the fields: a value that is a document
function text_read(text, what)
{
    const out = value_read(text, what);
    if ((out === null) || (typeof out !== 'object') || Array.isArray(out)) {
        throw Object.assign(new Error(`the ${what} is a document in braces, {…}`), {status: 400});
    }
    return out;
}

module.exports = mongodb_adapter;
