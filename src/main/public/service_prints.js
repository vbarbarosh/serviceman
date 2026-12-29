// Whether serviceman has the lines a service prints: those of what it drives, a program or an
// image. A folder of files prints none, and an app already running prints them where it was
// started.
//
//     view     a service of the status: {type: 'shell', …}
//     ->       true or false
function service_prints(view)
{
    return (view.type !== 'external') && (view.type !== 'files');
}

export default service_prints;
