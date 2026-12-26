// The copies of a service that run and gave no answer at the last look, as Health has them
// (problems_check); none while nobody has asked, nor from a status that names no copies
function service_silent(service)
{
    if ((service.phase !== 'running') || (Array.isArray(service.instances) === false)) {
        return [];
    }
    return service.instances.filter(v => (v.answer !== null) && (v.answer !== undefined) && (v.answer.state === 'bad'));
}

export default service_silent;
