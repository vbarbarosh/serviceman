// The tone a state pill takes for a state as the status says it: green for what runs, orange for
// what is on its way, red for what failed, grey for the rest
const TONES = {running: 'run', starting: 'busy', stopping: 'busy', failed: 'bad', lost: 'bad'};

function state_tone_of(state)
{
    return TONES[state] || 'idle';
}

export default state_tone_of;
