// What to run on a machine to see how its agent stands, and why it stopped: root's is kept up by the
// system's systemd, anybody else's by their own (bin/install). Who runs it the machine said as it
// linked; of one that has not since serviceman started nobody knows, and both are asked.
//
//     agent_status_command({user: 'user'})    // systemctl --user status serviceman-agent
function agent_status_command(resources)
{
    const user = ((resources === null) || (resources === undefined)) ? undefined : resources.user;
    if (user === undefined) {
        return 'systemctl status serviceman-agent; systemctl --user status serviceman-agent';
    }
    return (user === 'root') ? 'systemctl status serviceman-agent' : 'systemctl --user status serviceman-agent';
}

module.exports = agent_status_command;
