import page_under from './page_under.js';

// Why what the address names cannot be shown, said in its place (under_room) by the list it would
// be found in. It is heard while it stands on the page: a tab put away, as a machine's tabs are
// while another is open, takes its words with it, and says them again once it is back.
//
//     text    why, or '' while there is nothing to say
const under_trouble = {
    render: () => null,
    props: {
        text: {type: String, required: true},
    },
    data: function () {
        return {put_away: false};
    },
    computed: {
        text_now: function () {
            return this.put_away ? '' : this.text;
        },
    },
    watch: {
        text_now: {
            immediate: true,
            handler: function (text) {
                page_under.trouble_say(this, text);
            },
        },
    },
    activated: function () {
        this.put_away = false;
    },
    deactivated: function () {
        this.put_away = true;
    },
    unmounted: function () {
        page_under.trouble_say(this, '');
    },
};

export default under_trouble;
