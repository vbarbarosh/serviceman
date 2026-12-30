// What a rule of ufw does with what it is about, in words and with a sign: picked from in the form
// of a new one, and said on the page of each
const firewall_actions = [
    {value: 'allow', label: 'Allow', says: 'lets it through', icon: '<circle cx="12" cy="12" r="9"/><path d="M8 12.5l2.7 2.7L16 9.5"/>'},
    {value: 'deny', label: 'Deny', says: 'drops it, and answers nothing', icon: '<circle cx="12" cy="12" r="9"/><path d="M5.7 5.7l12.6 12.6"/>'},
    {value: 'reject', label: 'Reject', says: 'refuses it, and says so', icon: '<circle cx="12" cy="12" r="9"/><path d="M9 9l6 6M15 9l-6 6"/>'},
    {value: 'limit', label: 'Limit', says: 'lets it through, but not who tries 6 times in 30 seconds', icon: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'},
];

export default firewall_actions;
