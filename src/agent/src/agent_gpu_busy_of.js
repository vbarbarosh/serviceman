// How busy a machine's video cards are, 0 to 1, by what a line of servermon says of each: the busiest
// of them, for a laptop draws its screen on one card and computes on the other. null where none says it.
//
//     agent_gpu_busy_of([{name: '0000:00:02.0', busy: 3}, {name: '0000:01:00.0', busy: 95}])    // 0.95
function agent_gpu_busy_of(gpus)
{
    const shares = Array.isArray(gpus) ? gpus.map(v => v.busy).filter(v => (typeof v === 'number')) : [];
    return (shares.length === 0) ? null : Math.max(...shares)/100;
}

module.exports = agent_gpu_busy_of;
