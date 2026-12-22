import sql_key_from_step from './sql_key_from_step.js';

// The step of the address a SQL row's page is at, written from its key, for a person to read and
// for a reload to find the row by (sql_key_from_step). A text goes in quotes only where it would
// read as something else without them. A key with a value that is no text, number or boolean (a
// NULL, an array) has no step: null.
//
//     sql_step_of({order_id: 1, line_no: 2})                    // 'order_id=1,line_no=2'
//     sql_step_of({email: 'ann@example.com'})                   // 'email=ann@example.com'
//     sql_step_of({code: '7'})                                  // 'code="7"'
//     sql_step_of({id: {$numberLong: '9007199254740993'}})      // 'id=9007199254740993'
function sql_step_of(key)
{
    const parts = Object.entries(key).map(v => part_of(v[0], v[1]));
    return ((parts.length === 0) || parts.includes(null)) ? null : parts.join(',');
}

function part_of(name, value)
{
    const written = value_written(value);
    if (written === null) {
        return null;
    }
    return `${reads_back(`${name}=0`, name, 0) ? name : JSON.stringify(name)}=${written}`;
}

function value_written(value)
{
    if (typeof value === 'string') {
        return reads_back(`v=${value}`, 'v', value) ? value : JSON.stringify(value);
    }
    if ((typeof value === 'number') || (typeof value === 'boolean')) {
        return String(value);
    }
    if ((value === null) || (value === undefined)) {
        return null;
    }
    const digits = (value.$numberLong === undefined) ? value.$numberDecimal : value.$numberLong;
    return (typeof digits === 'string') ? digits : null;
}

// Whether a part written with no quotes is read as the one column with that very value. A space
// at an end is quoted too: an address is copied, and one there is lost
function reads_back(step, name, value)
{
    const key = sql_key_from_step(step);
    return (key !== null) && (Object.keys(key).length === 1) && (key[name] === value) && (/[\x00-\x1f\\]/.test(step) === false) && (/^\s|\s$|\s=|=\s/.test(step) === false);
}

export default sql_step_of;
