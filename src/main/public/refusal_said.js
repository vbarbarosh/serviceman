// What serviceman refuses something with, as a sentence: its own words begin with a capital letter,
// 'The token has a space in it', and a name stays as it is written, 'you/notes is empty'.
function refusal_said(text)
{
    return /^(?:the|no) /.test(text) ? text.slice(0, 1).toUpperCase() + text.slice(1) : text;
}

export default refusal_said;
