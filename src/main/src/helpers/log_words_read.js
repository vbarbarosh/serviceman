// A key and its value: a bare word, or JSON, whose strings may hold spaces; the end of a string
// may be cut off (log_trim)
const RE_PAIR = /(?:^| )([a-z_]+)=((?:"(?:[^"\\]|\\.)*(?:"|$)|[^\s"])+)/g;

// The details of a line as log_words wrote them -> what was behind each key, as text; what went
// as a JSON string without its quotes and escapes
//
//     'service=crm instance=1 reason="connect ECONNREFUSED 127.0.0.1:8081"'
//     -> {service: 'crm', instance: '1', reason: 'connect ECONNREFUSED 127.0.0.1:8081'}
function log_words_read(text)
{
    const out = Object.create(null);
    for (const [, key, value] of text.matchAll(RE_PAIR)) {
        out[key] = value.startsWith('"') ? string_read(value) : value;
    }
    return out;
}

// One that lost its end stands as it is
function string_read(text)
{
    try {
        return JSON.parse(text);
    }
    catch {
        return text;
    }
}

module.exports = log_words_read;
