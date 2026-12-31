const assert = require('assert');
const component_drawn = require('./component_drawn');
const path = require('path');
const test = require('node:test');

const PUBLIC = path.join(__dirname, '..', 'src', 'main', 'public');

test('a choice is pressed where it stands, and says which of them is picked', async function (t) {
    const seg_choice = (await import(path.join(PUBLIC, 'seg_choice.js'))).default;
    const picked = [];
    const options = [{value: false, label: 'the machine'}, {value: true, label: 'Docker', title: 'In a container'}, {value: 'x', label: 'away', disabled: true}];
    const {root, event, close} = component_drawn(seg_choice, {'modelValue': false, options, 'label': 'Runs in', 'onUpdate:modelValue': v => picked.push(v)});
    t.after(close);
    assert.strictEqual(root.find('span', 'Runs in').props.role, 'radiogroup');
    const buttons = root.find_all('button');
    assert.deepStrictEqual(buttons.map(v => [v.text(), v.props['aria-checked'], v.props.class, v.props.disabled]), [['the machine', 'true', 'on', false], ['Docker', 'false', '', false], ['away', 'false', '', true]]);
    assert.strictEqual(buttons[1].props.title, 'In a container');
    event(buttons[1], 'click');
    assert.deepStrictEqual(picked, [true]);
});
