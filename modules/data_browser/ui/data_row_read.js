import data_ask from './data_ask.js';

// One row of a table, or one document of a collection, read whole as it is now, by the text of
// what names it: a SQL row's key as JSON, an _id as the shell writes it (mongo_text_of). null for
// one that is not there: deleted, or its key changed.
//
//     await data_row_read(base, 'orders', '{"id":7}')
//     // {id: {id: 7}, item: {id: 7, status: 'paid'}, columns: ['id', 'status']}
//     await data_row_read(base, 'items', 'ObjectId(\'6b08…\')')
//     // {id: {$oid: '6b08…'}, item: {_id: {$oid: '6b08…'}, name: 'Mug'}, columns: null}
async function data_row_read(base, collection, id_text)
{
    const {item, columns, key} = await data_ask(base, 'GET', `document?${new URLSearchParams({collection, id: id_text})}`);
    if (item === null) {
        return null;
    }
    if (key === undefined) {
        return {id: item._id, item, columns: null};
    }
    return {id: Object.fromEntries(key.map(v => [v, item[v]])), item, columns};
}

export default data_row_read;
