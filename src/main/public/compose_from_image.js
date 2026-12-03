// The folder a docker image is kept as on its machine, written as a person would write it: a
// compose.yaml that runs the image as `docker run` would (its port on the machine's loopback,
// docker's init, its kept paths under data/), the variables in env, and data/ itself.
//
//     model  the New service form's: name, image, port, env [{name, value}],
//            volumes [{source, target, readonly}], network, init
//
//     [{path, text}] for each file, [{path, dir: true}] for each folder: compose.yaml, env when
//     there are variables, data/ and a folder in it for each kept path
function compose_from_image(model)
{
    const env = model.env.filter(v => v.name !== '');
    const volumes = model.volumes.filter(v => v.target !== '');
    const named = volumes.filter(v => kind_of(v.source) === 'volume').map(v => v.source);
    const lines = ['services:', `  ${model.name}:`, `    image: ${yaml_text(model.image)}`];
    if (model.init !== false) {
        lines.push('    init: true');
    }
    lines.push('    ports:', `      - ${yaml_text(`127.0.0.1::${model.port}`)}`);
    if (env.length > 0) {
        lines.push('    env_file: env');
    }
    if (volumes.length > 0) {
        lines.push('    volumes:');
        for (const volume of volumes) {
            lines.push(`      - ${yaml_text(`${source_of(volume)}:${volume.target}${volume.readonly ? ':ro' : ''}`)}`);
        }
    }
    const network = (model.network === undefined) ? '' : model.network;
    if (['host', 'none', 'bridge'].includes(network)) {
        lines.push(`    network_mode: ${network}`);
    }
    else if (network !== '') {
        lines.push('    networks:', `      - ${yaml_text(network)}`, 'networks:', `  ${yaml_text(network)}:`, '    external: true');
    }
    if (named.length > 0) {
        // a docker volume by its own name, as docker run takes it, not one compose names after the folder
        lines.push('volumes:');
        for (const name of named.filter((v, i) => named.indexOf(v) === i)) {
            lines.push(`  ${yaml_text(name)}:`, `    name: ${yaml_text(name)}`);
        }
    }
    const out = [{path: 'compose.yaml', text: lines.join('\n') + '\n'}];
    if (env.length > 0) {
        out.push({path: 'env', text: env.map(v => `${v.name}=${env_text(v.value)}\n`).join('')});
    }
    out.push({path: 'data', dir: true});
    for (const volume of volumes.filter(v => kind_of(v.source) === 'kept')) {
        out.push({path: `data/${slug_of(volume.target)}`, dir: true});
    }
    return out;
}

// '' a path kept for it; one with a / or a ~ a path of the machine; a bare name a docker volume
function kind_of(source)
{
    if (source === '') {
        return 'kept';
    }
    return (source.includes('/') || source.startsWith('~')) ? 'path' : 'volume';
}

function source_of(volume)
{
    return (kind_of(volume.source) === 'kept') ? `./data/${slug_of(volume.target)}` : volume.source;
}

// What a path inside the container is called in data/, as serviceman names a kept path:
// `/app/data` is `app-data`
function slug_of(target)
{
    return target.replace(/^\/+|\/+$/g, '').replace(/[^a-zA-Z0-9_.-]+/g, '-').toLowerCase();
}

// A YAML string, quoted; compose reads a $ as the start of a variable, and $$ as a $
function yaml_text(text)
{
    return JSON.stringify(String(text)).replace(/\$/g, '$$$$');
}

// A value of env as compose's env_file reads it back: in double quotes, with \, ", $ and the
// line breaks escaped (a bare value would lose what follows a ` #`, and take $HOME for a variable)
function env_text(value)
{
    return '"' + String(value).replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\$/g, '$$$$').replace(/\n/g, '\\n').replace(/\r/g, '\\r') + '"';
}

export default compose_from_image;
