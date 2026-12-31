const assert = require('assert');
const fs = require('fs');
const path = require('path');
const test = require('node:test');

const ROOT = path.join(__dirname, '..');
const page_css = text_of('src/main/public/serviceman.css');

function text_of(file)
{
    return fs.readFileSync(path.join(ROOT, file), 'utf8');
}

// The first rule of a stylesheet that is for this selector alone
function rule_of(css, selector)
{
    const from = css.indexOf(`\n${selector} {\n`);
    assert.notStrictEqual(from, -1, selector);
    return css.slice(from, css.indexOf('\n}', from));
}

// What a page leaves at each of its sides in a window this wide, by its stylesheet
function side_of(width)
{
    const [edge, edge_phone] = page_css.match(/\n +--page-edge: \d+px;/g).map(v => Number(/\d+/.exec(v)[0]));
    const page = Number(/\n {4}--page-x: max\(var\(--page-edge\), \(100vw - (\d+)px\)\/2\);\n/.exec(page_css)[1]);
    return Math.max((width > 600) ? edge : edge_phone, (width - page)/2);
}

// On a monitor 5000 px wide a name stood at one end of the desk and its buttons at the other
test('a page is no wider than on a full-HD screen, and stands in the middle of a wider window', function () {
    const cases = [
        [360, 12, 336],
        [600, 12, 576],
        [601, 24, 553],
        [1536, 24, 1488],
        [1920, 24, 1872],
        [1921, 24.5, 1872],
        [2560, 344, 1872],
        [5000, 1564, 1872],
    ];
    for (const [width, side, page] of cases) {
        assert.deepStrictEqual([side_of(width), width - 2*side_of(width)], [side, page], `a window of ${width} px`);
    }
});

test('what crosses the window has its words and buttons over the page', function () {
    for (const selector of ['#trouble', 'header', '.crumbs-bar', '.item-slim-bar', 'article']) {
        assert.match(rule_of(page_css, selector), /\n {4}padding: (?:\S+ )?var\(--page-x\)(?: \S+)?;/, selector);
    }
    assert.match(rule_of(page_css, '.item-card'), /\n {4}margin: 24px var\(--page-x\) 0;/);

    // The button that closes the bar of problems is a square at the bar's end, not at the window's
    assert.match(rule_of(page_css, '#problems-bar'), /\n {4}padding: 0 calc\(var\(--page-x\) - var\(--page-edge\)\);/);
    assert.match(rule_of(page_css, '#problems-bar .problems-show'), /\n {4}padding: \.45rem var\(--page-edge\);/);
});

// Two pages borrow serviceman's stylesheet: with its margin alone their lists went to the middle, and
// left the modules' names and the heads at the window's ends
test('the modules on this computer and the Files app stand in the middle whole', function () {
    const files_css = text_of('modules/file_manager/app/public/files_app.css');
    const modules_css = text_of('src/module-host/public/module_host.css');
    for (const [css, head] of [[files_css, '.fa-head'], [modules_css, '.mh-head']]) {
        assert.match(rule_of(css, head), /\n {4}padding: \.6rem calc\(var\(--page-x\) - var\(--page-edge\) \+ 1rem\);/, head);
    }
    assert.match(rule_of(modules_css, '.mh-main'), /\n {4}--page-x: var\(--page-edge\);/);
    assert.deepStrictEqual(modules_css.match(/\n {4}[^\n]*--beside[^\n]*/g).map(v => v.trim()), [
        '--beside: calc(var(--page-x) - var(--page-edge));',
        'grid-template-columns: calc(var(--beside) + 11rem) minmax(0, 1fr);',
        'padding: .75rem .5rem .75rem calc(var(--beside) + .5rem);',
        'padding: var(--room-y) calc(var(--beside) + var(--room-x)) 2rem var(--room-x);',
        'margin: calc(-1 * var(--room-y)) calc(-1 * (var(--beside) + var(--room-x))) 0 calc(-1 * var(--room-x));',
        'padding-right: calc(var(--beside) + var(--room-x) + var(--page-x));',
    ]);
});
