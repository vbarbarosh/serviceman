// A column and its value, each bare or a JSON text in quotes, up to the comma or the end
const RE_PART = /("(?:[^"\\]|\\.)*"|[^=,"]+)=("(?:[^"\\]|\\.)*"|[^,"]+)(,|$)/y;
const RE_NUMBER = /^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?$/;
const RE_INTEGER = /^-?\d+$/;

// A SQL row's key, from the step of the address its page is at (sql_step_of): each column of it
// with its value. A number JavaScript would round keeps its digits, as the module's server keeps
// them. A step that is no key is null.
//
//     sql_key_from_step('order_id=1,line_no=2')         // {order_id: 1, line_no: 2}
//     sql_key_from_step('email=ann@example.com')        // {email: 'ann@example.com'}
//     sql_key_from_step('code="7"')                     // {code: '7'}
//     sql_key_from_step('id=9007199254740993')          // {id: {$numberLong: '9007199254740993'}}
//     sql_key_from_step('row-7')                        // null
function sql_key_from_step(step)
{
    const pairs = [];
    let begin = 0;
    let more = true;
    while (more) {
        RE_PART.lastIndex = begin;
        const part = RE_PART.exec(step);
        if (part === null) {
            return null;
        }
        const name = text_read(part[1]);
        const value = part[2].startsWith('"') ? text_read(part[2]) : bare_read(part[2]);
        if ((name === null) || (value === null)) {
            return null;
        }
        pairs.push([name, value]);
        begin = RE_PART.lastIndex;
        more = (part[3] === ',');
    }
    return Object.fromEntries(pairs);
}

// A text as it stands, or out of its quotes; null for quotes that hold no JSON text
function text_read(text)
{
    if (text.startsWith('"') === false) {
        return text;
    }
    try {
        return JSON.parse(text);
    }
    catch {
        return null;
    }
}

// What is not in quotes: a number, true or false, or a text that reads as none of them
function bare_read(text)
{
    if ((text === 'true') || (text === 'false')) {
        return (text === 'true');
    }
    if (RE_NUMBER.test(text) === false) {
        return text;
    }
    const number = Number(text);
    if (String(number) === text) {
        return number;
    }
    return RE_INTEGER.test(text) ? {$numberLong: text} : {$numberDecimal: text};
}

export default sql_key_from_step;
