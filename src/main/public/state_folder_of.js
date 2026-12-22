// serviceman's state dir as its owner sees it beside the config: data/ under bin/run
function state_folder_of(state)
{
    return (typeof state.state_dir === 'string') ? state.state_dir.replace(/\/+$/, '').split('/').pop() : 'data';
}

export default state_folder_of;
