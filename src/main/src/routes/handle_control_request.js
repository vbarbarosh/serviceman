const address_ways_read = require('../helpers/address_ways_read');
const agent_bundle = require('../../../agent/bundler/agent_bundle');
const agent_install_sh = require('../helpers/agent_install_sh');
const agent_sign_key = require('../helpers/agent_sign_key');
const agent_signature = require('../helpers/agent_signature');
const app_address_of = require('../helpers/app_address_of');
const app_apply_config = require('../helpers/app_apply_config');
const app_boards_of = require('../helpers/app_boards_of');
const app_domain_names = require('../helpers/app_domain_names');
const app_env_check = require('../helpers/app_env_check');
const app_env_put = require('../helpers/app_env_put');
const app_env_read = require('../helpers/app_env_read');
const app_env_save = require('../helpers/app_env_save');
const app_file_browser_put = require('../helpers/app_file_browser_put');
const app_files_put = require('../helpers/app_files_put');
const app_files_rename = require('../helpers/app_files_rename');
const app_folder_put = require('../helpers/app_folder_put');
const app_github_put = require('../helpers/app_github_put');
const app_php_put = require('../helpers/app_php_put');
const app_socket_put = require('../helpers/app_socket_put');
const app_tailnet_of = require('../helpers/app_tailnet_of');
const app_token_refusal = require('../helpers/app_token_refusal');
const apps_path_now = require('../helpers/apps_path_now');
const apt_all_run = require('../helpers/apt_all_run');
const apt_run = require('../helpers/apt_run');
const boards_app_remove = require('../helpers/boards_app_remove');
const body_bytes_read = require('../body_bytes_read');
const body_fields = require('../body_fields');
const body_file_write = require('../body_file_write');
const config_file_save = require('../helpers/config_file_save');
const config_from_file = require('../helpers/config_from_file');
const config_locked = require('../helpers/config_locked');
const container_disk = require('../../../../modules/docker/server/container_disk');
const control_allowed = require('../control_allowed');
const control_caller = require('../helpers/control_caller');
const control_host_allowed = require('../control_host_allowed');
const control_route_right = require('../helpers/control_route_right');
const control_same_origin = require('../control_same_origin');
const control_token_live = require('../helpers/control_token_live');
const control_token_refusal = require('../helpers/control_token_refusal');
const control_token_status = require('../helpers/control_token_status');
const copy_straight_of = require('../helpers/copy_straight_of');
const crypto = require('crypto');
const databases_read = require('../helpers/databases_read');
const disks_serve = require('../../../../modules/disks/server/disks_serve');
const doc_read = require('../helpers/doc_read');
const docker_exec_connect = require('../helpers/docker_exec_connect');
const docker_folder_override_refusal = require('../helpers/docker_folder_override_refusal');
const docker_serve = require('../../../../modules/docker/server/docker_serve');
const docker_shell = require('../helpers/docker_shell');
const docker_shell_said = require('../helpers/docker_shell_said');
const docs_list = require('../helpers/docs_list');
const doors_tell = require('../helpers/doors_tell');
const fence_before = require('../helpers/fence_before');
const file_manager_serve = require('../../../../modules/file_manager/server/file_manager_serve');
const file_manager_transfers_serve = require('../../../../modules/file_manager/server/file_manager_transfers_serve');
const firewall_serve = require('../../../../modules/firewall/server/firewall_serve');
const format_bytes = require('@vbarbarosh/node-helpers/src/format_bytes');
const format_duration_ms = require('../../../helpers/format_duration_ms');
const forward_token_refusal = require('../helpers/forward_token_refusal');
const from_loopback_page = require('../helpers/from_loopback_page');
const from_this_machine = require('../helpers/from_this_machine');
const fs = require('fs');
const fs_grant_covers = require('../helpers/fs_grant_covers');
const fs_grant_make = require('../helpers/fs_grant_make');
const fs_grant_of = require('../helpers/fs_grant_of');
const fs_grant_read = require('../helpers/fs_grant_read');
const fs_host_of = require('../helpers/fs_host_of');
const github_address_parse = require('../helpers/github_address_parse');
const github_commit_last = require('../helpers/github_commit_last');
const github_token_from_text = require('../helpers/github_token_from_text');
const github_token_name = require('../helpers/github_token_name');
const github_token_read = require('../helpers/github_token_read');
const github_token_write = require('../helpers/github_token_write');
const handle_control_tokens = require('./handle_control_tokens');
const handle_database_browse = require('./handle_database_browse');
const handle_databases = require('./handle_databases');
const handle_logline_viewer = require('./handle_logline_viewer');
const handle_shared_folders = require('./handle_shared_folders');
const handle_sqlite_browse = require('./handle_sqlite_browse');
const handle_token_uses = require('./handle_token_uses');
const health_from_views = require('../helpers/health_from_views');
const health_seen_now = require('../helpers/health_seen_now');
const link_test = require('../helpers/link_test');
const load_test_log_path = require('../helpers/load_test_log_path');
const load_test_run = require('../helpers/load_test_run');
const load_test_stop = require('../helpers/load_test_stop');
const load_test_url = require('../helpers/load_test_url');
const log_event = require('../helpers/log_event');
const log_within = require('../helpers/log_within');
const logline_admin_call = require('../helpers/logline_admin_call');
const logline_compare = require('../helpers/logline_compare');
const logline_from_json = require('../helpers/logline_from_json');
const logline_place = require('../helpers/logline_place');
const logline_update = require('../helpers/logline_update');
const logline_viewer_of = require('../helpers/logline_viewer_of');
const machine_restart = require('../helpers/machine_restart');
const machine_restart_facts = require('../helpers/machine_restart_facts');
const mcp_bundle = require('../../../mcp/bundler/mcp_bundle');
const module_mount_of = require('../helpers/module_mount_of');
const module_route = require('../helpers/module_route');
const os = require('os');
const package_json = require('../../../../package.json');
const packages_serve = require('../../../../modules/packages/server/packages_serve');
const path = require('path');
const problems_check = require('../helpers/problems_check');
const problems_of_tailnet_cert = require('../helpers/problems_of_tailnet_cert');
const processes_serve = require('../../../../modules/processes/server/processes_serve');
const program_devices = require('../../../helpers/program_devices');
const recording_route = require('./recording_route');
const remote_call = require('../helpers/remote_call');
const remote_can = require('../helpers/remote_can');
const remote_containers_running = require('../helpers/remote_containers_running');
const remote_devices_keep = require('../helpers/remote_devices_keep');
const remote_disk = require('../helpers/remote_disk');
const remote_file_read = require('../helpers/remote_file_read');
const remote_hardware_read = require('../helpers/remote_hardware_read');
const remote_is_busy = require('../helpers/remote_is_busy');
const remote_kind_of = require('../helpers/remote_kind_of');
const remote_metrics_read = require('../helpers/remote_metrics_read');
const remote_removed_add = require('../helpers/remote_removed_add');
const remote_rename_ties = require('../helpers/remote_rename_ties');
const remote_said_refusal = require('../helpers/remote_said_refusal');
const remote_tags = require('../helpers/remote_tags');
const remote_update_call = require('../helpers/remote_update_call');
const remote_uptime_read = require('../helpers/remote_uptime_read');
const render_error_page = require('../helpers/render_error_page');
const render_index_collection = require('../render_index_collection');
const render_sign_in_page = require('../helpers/render_sign_in_page');
const route_param = require('../helpers/route_param');
const secrets_read = require('../helpers/secrets_read');
const secrets_write = require('../helpers/secrets_write');
const security_check = require('../helpers/security_check');
const security_view = require('../helpers/security_view');
const send_json = require('../helpers/send_json');
const serve_static_file = require('../helpers/serve_static_file');
const service_compose_folder = require('../helpers/service_compose_folder');
const service_ensure_running = require('../helpers/service_ensure_running');
const service_env_kept = require('../helpers/service_env_kept');
const service_env_names = require('../helpers/service_env_names');
const service_github_news = require('../helpers/service_github_news');
const service_held_set = require('../helpers/service_held_set');
const service_image_pull = require('../helpers/service_image_pull');
const service_lines = require('../helpers/service_lines');
const service_move_refusal = require('../helpers/service_move_refusal');
const service_move_route = require('./service_move_route');
const service_move_view = require('../helpers/service_move_view');
const service_moves = require('../helpers/service_moves');
const service_never_started = require('../helpers/service_never_started');
const service_phase = require('../helpers/service_phase');
const service_reinstall = require('../helpers/service_reinstall');
const service_rename_ties = require('../helpers/service_rename_ties');
const service_replace = require('../helpers/service_replace');
const service_restart = require('../helpers/service_restart');
const service_stop = require('../helpers/service_stop');
const service_storage_rename = require('../helpers/service_storage_rename');
const service_try_again = require('../helpers/service_try_again');
const service_uptime_read = require('../helpers/service_uptime_read');
const service_version_folder = require('../helpers/service_version_folder');
const service_visits = require('../helpers/service_visits');
const service_zip_replace = require('../helpers/service_zip_replace');
const serviceman_here = require('../helpers/serviceman_here');
const services_held = require('../helpers/services_held');
const skins_read = require('../skins_read');
const socket_pending = require('../helpers/socket_pending');
const socket_place = require('../helpers/socket_place');
const stream_open = require('../helpers/stream_open');
const stream_read = require('../helpers/stream_read');
const streams_of = require('../helpers/streams_of');
const tailnet_name_read = require('../helpers/tailnet_name_read');
const tailscale_view = require('../helpers/tailscale_view');
const term_create_refusal = require('../../../helpers/term_create_refusal');
const term_name_valid = require('../../../helpers/term_name_valid');
const terminal_serve = require('../../../../modules/terminal/server/terminal_serve');
const terminals_seen = require('../helpers/terminals_seen');
const token_fence = require('../helpers/token_fence');
const token_sees_service = require('../helpers/token_sees_service');
const token_use_request = require('../helpers/token_use_request');
const transfer_queue = require('../../../../modules/file_manager/server/transfer_queue');
const transfer_store = require('../../../../modules/file_manager/server/transfer_store');
const url_logged = require('../helpers/url_logged');
const view_from_forward = require('../helpers/view_from_forward');
const view_from_mount = require('../helpers/view_from_mount');
const view_from_remote = require('../helpers/view_from_remote');
const view_from_service = require('../helpers/view_from_service');
const volumes_of_app = require('../helpers/volumes_of_app');
const volumes_serve = require('../../../../modules/volumes/server/volumes_serve');
const vulnerabilities_kept = require('../helpers/vulnerabilities_kept');
const vulnerabilities_serve = require('../../../../modules/vulnerabilities/server/vulnerabilities_serve');
const vulnerabilities_view = require('../helpers/vulnerabilities_view');
const wall_copy = require('../helpers/wall_copy');
const wants_html = require('../wants_html');
const worst_first = require('../helpers/worst_first');

const BODY_LIMIT_BYTES = 1024*1024;
// A zip of an app folder, written to a file while it comes and read from there a file at a
// time: an app with its models and assets, not a disk image
const ZIP_LIMIT_BYTES = 64*1024*1024*1024;
// One PHP file, an app of its own: Adminer is under a megabyte
const PHP_LIMIT_BYTES = 16*1024*1024;

const RE_ACTION = /^\/api\/v1\/services\/([^/]+)\/(start|stop|restart|update|pull|replace)$/;
const RE_ZIP = /^\/api\/v1\/services\/([^/]+)\/zip$/;
const RE_MOVE = /^\/api\/v1\/services\/([^/]+)\/move(\/left)?$/;
const RE_APPS = /^\/api\/v1\/apps\/([^/]+)$/;
const RE_APP_SOCKET = /^\/api\/v1\/apps\/([^/]+)\/socket$/;
const RE_APP_PHP = /^\/api\/v1\/apps\/([^/]+)\/php$/;
const RE_APP_FILE_BROWSER = /^\/api\/v1\/apps\/([^/]+)\/file-browser$/;
const RE_APP_GITHUB = /^\/api\/v1\/apps\/([^/]+)\/github$/;
const RE_APP_FOLDER = /^\/api\/v1\/apps\/([^/]+)\/folder$/;
const RE_APP_ENV = /^\/api\/v1\/apps\/([^/]+)\/env$/;
const RE_REMOTE = /^\/api\/v1\/remotes\/([^/]+)$/;
const RE_REMOTE_SCREENSHOT = /^\/api\/v1\/remotes\/([^/]+)\/screenshot$/;
const RE_REMOTE_KIND = /^\/api\/v1\/remotes\/([^/]+)\/kind$/;
const RE_REMOTE_LOGS = /^\/api\/v1\/remotes\/([^/]+)\/logs$/;
// A database's name on its page's address, as its server says it: MySQL's samples are capitalised
const RE_DATABASE_SHOWN = /^[A-Za-z][A-Za-z0-9_]{0,63}$/;
// The File Manager module's API, one machine's disk under each
const RE_REMOTE_FS = /^\/api\/v1\/remotes\/([^/]+)\/fs(\/.*)?$/;
const RE_REMOTE_FS_OPEN = /^\/api\/v1\/remotes\/([^/]+)\/fs\/open(\/.*)$/;
// A page among a machine's files, which is granted its folder; any other file is granted alone
const RE_PAGE_FILE = /\.(html?|xhtml|svg)$/i;
// How long a grant in an address lasts, and the one kept as a cookie after it
const FS_GRANT_OPEN_MS = 60000;
const FS_GRANT_MS = 3600000;
const RE_UPLOAD_PART = /^\/api\/v1\/remotes\/[^/]+\/fs\/upload\/part$/;
// The Docker module's API, one machine's docker engine under each
const RE_REMOTE_DOCKER = /^\/api\/v1\/remotes\/([^/]+)\/docker(\/.*)?$/;
const RE_CONTAINER_FS = /^\/containers\/([0-9a-f]{12,64})\/fs(\/.*)?$/;
// The Firewall module's API, one machine's firewall and ports under each
const RE_REMOTE_FIREWALL = /^\/api\/v1\/remotes\/([^/]+)\/firewall(\/.*)?$/;
// The Data browser module's API, one database's data under each, and a SQLite file's of a
// machine, its path one word of the address
const RE_DATABASE_BROWSE = /^\/api\/v1\/databases\/([^/]+)\/([^/]+)\/browse(\/.*)?$/;
const RE_SQLITE_BROWSE = /^\/api\/v1\/remotes\/([^/]+)\/sqlite\/([^/]+)\/browse(\/.*)?$/;
// The Volumes module's API, one machine's encrypted volumes under each
const RE_REMOTE_VOLUMES = /^\/api\/v1\/remotes\/([^/]+)\/volumes(\/.*)?$/;
// Copies of files from one machine to another, run here and not by a page
const RE_TRANSFERS = /^\/api\/v1\/transfers(\/.*)?$/;
// The Processes, Disks and Packages modules' APIs, one machine's under each
const RE_REMOTE_PROCESSES = /^\/api\/v1\/remotes\/([^/]+)\/processes(\/.*)?$/;
const RE_STREAM = /^\/api\/v1\/streams\/([^/]+)$/;
const RE_REMOTE_TERMINALS = /^\/api\/v1\/remotes\/([^/]+)\/terminals(\/.*)?$/;
const RE_REMOTE_METRICS = /^\/api\/v1\/remotes\/([^/]+)\/metrics$/;
const RE_REMOTE_UPTIME = /^\/api\/v1\/remotes\/([^/]+)\/uptime$/;
const RE_REMOTE_HARDWARE = /^\/api\/v1\/remotes\/([^/]+)\/hardware$/;
const RE_REMOTE_DEVICE_OPEN = /^\/api\/v1\/remotes\/([^/]+)\/devices\/open$/;
const RE_REMOTE_RESTART = /^\/api\/v1\/remotes\/([^/]+)\/restart$/;
const RE_REMOTE_PORTS = /^\/api\/v1\/remotes\/([^/]+)\/ports$/;
const RE_REMOTE_DISKS = /^\/api\/v1\/remotes\/([^/]+)\/disks(\/.*)?$/;
const RE_REMOTE_VULNERABILITIES = /^\/api\/v1\/remotes\/([^/]+)\/vulnerabilities(\/.*)?$/;
const RE_REMOTE_PACKAGES = /^\/api\/v1\/remotes\/([^/]+)\/packages(\/.*)?$/;
// ps and ss answer at once; the wait is for a machine thinking about it
const MACHINE_READ_TIMEOUT_MS = 15000;
// What the Security page mends with a click, and how long one may take: installing
// unattended-upgrades fetches apt's lists first
const SECURITY_MENDS = ['ssh_passwords_off', 'ssh_passwords_on', 'auto_updates_on'];
const SECURITY_MEND_TIMEOUT_MS = 6*60*1000;

// udev reads its rules anew and looks at one device; the root half gives each of its steps 20 seconds
const DEVICE_OPEN_TIMEOUT_MS = 90000;
// A count of a whole disk reads every folder on it; the agent gives up a little before this
const DISK_USAGE_TIMEOUT_MS = 300000;
const METRICS_RANGES = ['10m', '1h', '24h', '7d', '30d'];
const RE_REMOTE_AGENT = /^\/api\/v1\/remotes\/([^/]+)\/agent-update$/;
const RE_REMOTE_LINK_TEST = /^\/api\/v1\/remotes\/([^/]+)\/link-test$/;
// A screen is a few megabytes over a link, and a machine that will not take the picture says
// so quickly; the wait is for the one that thinks about it
const SCREENSHOT_TIMEOUT_MS = 30000;
// ufw takes a second or two to write its rules; the agent gives up on it at thirty
const UFW_TIMEOUT_MS = 40000;
// Making a volume copies the plain files in, which takes as long as they are big
const VOLUME_TIMEOUT_MS = 600000;
const RE_SERVICE = /^\/api\/v1\/services\/([^/]+)$/;
const RE_SERVICE_LINES = /^\/api\/v1\/services\/([^/]+)\/lines$/;
const RE_SERVICE_GITHUB = /^\/api\/v1\/services\/([^/]+)\/github$/;
const RE_SERVICE_UPTIME = /^\/api\/v1\/services\/([^/]+)\/uptime$/;
// A label a service's lines are narrowed by, as Logline names its labels: `stream:stderr`
const RE_LINES_LABEL = /^([A-Za-z0-9_.-]{1,64}):(.*)$/s;
// A line's time in milliseconds, for its surroundings: 13 digits until the year 2286
const RE_LINES_AROUND = /^[0-9]{1,15}$/;
// More labels than a line has are not asked of Logline
const LINES_LABELS_MAX = 16;
const RE_DOC = /^\/api\/v1\/docs\/(.+)$/;
const RE_LOAD_TEST = /^\/api\/v1\/load-tests\/([^/]+)$/;
const RE_LOAD_TEST_DO = /^\/api\/v1\/load-tests\/([^/]+)\/(run|stop)$/;
const RE_LOAD_TEST_LOG = /^\/api\/v1\/load-test-runs\/([0-9a-f]+)\/log$/;

const RE_SECRET = /^[a-zA-Z0-9][a-zA-Z0-9_.-]*$/;
// The uid of the group a log line belongs to: [time][uid][sender] words

const PUBLIC_ROOT = path.join(__dirname, '..', '..', 'public');
const MODULES_ROOT = path.join(__dirname, '..', '..', '..', '..', 'modules');
const MODULE_NAMES = ['docker', 'file_manager', 'terminal', 'firewall', 'data_browser', 'volumes', 'processes', 'disks', 'packages', 'vulnerabilities'];
// Where the page's files import from besides their own folder, by how the import begins: a
// module's files by its name, as the import map has it, and the page's own from a module's
const IMPORT_ROOTS = Object.assign({'../../': PUBLIC_ROOT}, Object.fromEntries(MODULE_NAMES.map(v => [`${v}/`, path.join(MODULES_ROOT, v, 'ui')])));
const CONTROL_SITE = {name: 'serviceman', type: 'static', root: PUBLIC_ROOT, fresh: true, imports: IMPORT_ROOTS, one_page: true, home: true};

// The addresses the control page has, besides the front: a pane with a word of its own, and a
// page per service and per machine with its tabs. Anything else is a mistyped address, and gets
// a 404 rather than the front page — which opens whatever it opens first, and looks like an answer.
const PAGE_PANES = ['categories', 'health', 'security', 'services', 'remotes', 'addresses', 'config', 'docs', 'storage', 'shared-folders', 'databases', 'secrets', 'tokens', 'networking', 'forwards', 'mounts', 'boards', 'join', 'map', 'logline', 'authwall', 'load-tests', 'tailscale'];
const PAGE_LISTS = {
    databases: {name: 'Databases', one: 'database server', has: (app, name) => databases_read(app).servers.some(v => (v.name === name))},
    remotes: {name: 'Remotes', one: 'machine', has: (app, name) => (app.remote_by_name[name] !== undefined)},
    services: {name: 'Services', one: 'service', has: (app, name) => (app.service_by_name[name] !== undefined)},
};
const SERVICE_TABS = ['overview', 'settings', 'logs', 'files', 'data', 'shell'];

// The forms of a new app, each a page under the list of services: /services/new/github
const SERVICE_FORMS = ['file-browser', 'github', 'php', 'socket'];
const REMOTE_TABS = ['overview', 'services', 'databases', 'configure', 'files', 'docker', 'firewall', 'logs', 'ports', 'processes', 'disks', 'packages', 'vulnerabilities', 'settings', 'shell', 'install'];
// What opens under a page's list, in the address after the page's own, * being a thing of the
// list, whatever its name: its page at /tokens/<id>, the form of a new one at /tokens/new; a
// page of several lists says which one, as /health/machines/<name> does, and one that asks before
// it acts what it asks, /health/restart/<name>
const PANE_UNDER = {
    addresses: ['*'],
    authwall: ['new'],
    boards: ['*'],
    docs: ['*', '*/*'],
    forwards: ['*'],
    health: ['forwards/*', 'lines/*', 'logline/*', 'machines/*', 'restart/*', 'services/*'],
    'load-tests': ['*', '*/*'],
    logline: ['days/*', 'where'],
    mounts: ['*'],
    networking: ['*'],
    secrets: ['*'],
    security: ['*'],
    'shared-folders': ['*', '*/*'],
    storage: ['folders/*', 'volumes/*'],
    tailscale: ['*'],
    tokens: ['*', '*/*'],
};

// The same under a table browsed: a row's page or a new one's form, and the form a row is edited in
const BROWSE_UNDER = ['*', '*/edit'];

// The same under a machine's tab: /remotes/<name>/processes/<pid>
const REMOTE_TAB_UNDER = {
    configure: ['restart'],
    disks: ['*'],
    docker: ['containers/*', 'containers/*/files', 'containers/*/shell', 'free/*', 'images/*', 'networks/*', 'run', 'volumes/*', 'volumes/*/files', 'volumes/*/shell'],
    firewall: ['ports/*', 'rules/*'],
    logs: ['folders/*'],
    packages: ['*'],
    processes: ['*'],
    vulnerabilities: ['*'],
};

// The same under a service's tab: /services/<name>/settings/addresses/new
const SERVICE_TAB_UNDER = {
    settings: ['addresses/new'],
};
const SKINS_ROOT = path.join(__dirname, '..', '..', 'skins');
const SKINS_SITE = {name: 'serviceman-skins', type: 'static', root: SKINS_ROOT, fresh: true};
// The page halves of the modules, each served from the ui folder of its own module
const RE_MODULE = /^\/modules\/([^/]+)\//;
const MODULE_SITES = Object.fromEntries(MODULE_NAMES.map(v => [v, {name: v, type: 'static', root: IMPORT_ROOTS[`${v}/`], fresh: true, imports: IMPORT_ROOTS}]));

// The control page and the calls behind it
function handle_control_request(app, req, res)
{
    socket_pending(req.socket, res);
    // Under the connection it came in on, not a group of its own: what a control request
    // causes gets groups, the asking does not
    return log_within(req.socket.log_group, () => control_answer(app, req, res).catch(e => status_answer(req, res, e)));
}

// What is wrong with a request is answered with its own status: a body that is not JSON (400),
// one above the limit (413), a Host that is no host name (400). Anything else is serviceman's
// own fault and goes on to the 500 page.
function status_answer(req, res, error)
{
    if ((typeof error.status !== 'number') || res.headersSent) {
        throw error;
    }
    if (error.status === 413) {
        // The rest of the body is never read: the connection closes behind the answer
        res.once('finish', function () {
            req.destroy();
        });
        res.writeHead(413, {'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', connection: 'close'});
        res.end(JSON.stringify({error: error.message}));
        return;
    }
    send_json(res, error.status, {error: error.message});
}

async function control_answer(app, req, res)
{
    const url = new URL(req.url, 'http://serviceman.invalid');
    // phone.fs.serviceman.localhost is the files of phone, the whole disk under the address's
    // root — so a page served from it finds its neighbours by relative links alone. The name
    // is the control host with two labels in front, so a stranger's name still reaches
    // nothing, and the same wall stands: who may not open the control page may not open this.
    const fs_host = fs_host_of(app, req);
    if (fs_host !== null) {
        if (control_allowed(app, req) === false) {
            control_refuse(app, req, res);
            return;
        }
        if ((req.method !== 'GET') && (req.method !== 'HEAD')) {
            render_error_page(res, 405, 'Only GET is served here', `${fs_host} is a machine's files`);
            return;
        }
        await fs_host_answer(app, req, res, url, fs_host);
        return;
    }
    // The agent is public code and holds no secret; a machine far away must be able to take it.
    // Beside it, the host's signature of it and the public key to check it with: a machine
    // installed from this host takes an update from this host alone.
    if ((url.pathname === '/api/v1/agent.js') && (req.method === 'GET')) {
        send_script(res, agent_bundle(), 'serviceman-agent.js');
        return;
    }
    if ((url.pathname === '/api/v1/agent.js.sig') && (req.method === 'GET')) {
        send_text(res, agent_signature(app, agent_bundle()));
        return;
    }
    if ((url.pathname === '/api/v1/agent.pub') && (req.method === 'GET')) {
        send_text(res, agent_sign_key(app).public_line);
        return;
    }
    // serviceman-mcp is public code too, the same as in the repository, and holds no secret: a
    // box takes it before it has anything, and the token it sends with every call is given to
    // it where it runs, never written into it. What that token may do is decided at each call.
    if ((url.pathname === '/api/v1/serviceman-mcp.js') && (req.method === 'GET')) {
        send_script(res, mcp_bundle(), 'serviceman-mcp.js');
        return;
    }
    // The installer carries no secret either, and it has to be readable by a machine that has
    // nothing yet — the token is given to it, not baked into it
    if ((url.pathname === '/api/v1/install.sh') && (req.method === 'GET')) {
        send_install(app, req, res);
        return;
    }
    if ((control_allowed(app, req) === false) || (control_host_allowed(app, req) === false)) {
        control_refuse(app, req, res);
        return;
    }
    // A page on another site may send a write here from the operator's own browser
    if ((req.method !== 'GET') && (req.method !== 'HEAD') && (control_same_origin(req) === false)) {
        cross_site_refuse(app, req, res);
        return;
    }
    // Signing in is how a token is brought, so it is the one door open without one
    if (url.pathname === '/api/v1/session') {
        if (await handle_control_tokens(app, req, res, url) === false) {
            send_json(res, 405, {error: 'the session is opened with POST and closed with DELETE'});
        }
        return;
    }
    // Every other request brings a token. The owner's may do everything; an agent's may do what
    // its rights allow, of its own machines, and nothing else.
    const caller = control_caller(app, req);
    if (caller === null) {
        token_refuse(app, req, res, url);
        return;
    }
    if ((caller.owner === false) && (token_allowed(app, req, res, url, caller.token) === false)) {
        return;
    }
    // Every change asked of the control page is written down: what it was, and from where.
    // A HEAD asks, it changes nothing — a player probing a file is not a change. Nor is each
    // part of a file sent in parts: the file is written down once, when it is in. Nor is a query
    // of Logline's viewer, a read, every few seconds while it follows: each line about one would
    // reach Logline, and come back to the viewer as a new line.
    if ((req.method !== 'GET') && (req.method !== 'HEAD') && (RE_UPLOAD_PART.test(url.pathname) === false) && (url.pathname !== handle_logline_viewer.DOOR)) {
        log_event(app, 'control_change', {client: req.socket.remoteAddress, method: req.method, path: url_logged(req.url)});
    }
    if (url.pathname === '/api/v1/status') {
        send_json(res, 200, state_from_app(app));
        return;
    }
    if (await handle_control_tokens(app, req, res, url)) {
        return;
    }
    if (await handle_token_uses(app, req, res, url)) {
        return;
    }
    if (await recording_route(app, req, res, url)) {
        return;
    }
    if (await handle_shared_folders(app, req, res, url)) {
        return;
    }
    if (await handle_databases(app, req, res, url)) {
        return;
    }
    if ((url.pathname === '/navplace') && (req.method === 'GET')) {
        collection_send(app, res);
        return;
    }
    if ((url.pathname === '/api/v1/image-ports') && (req.method === 'GET')) {
        await image_ports(app, res, url.searchParams.get('image'), url.searchParams.get('remote'));
        return;
    }
    if ((url.pathname === '/api/v1/tailscale') && (req.method === 'GET')) {
        send_json(res, 200, await tailscale_view(app));
        return;
    }
    if ((url.pathname === '/api/v1/modules') && (req.method === 'GET')) {
        modules_send(res);
        return;
    }
    if ((url.pathname === '/api/v1/docs') && (req.method === 'GET')) {
        send_json(res, 200, {groups: await docs_list()});
        return;
    }
    const doc_asked = RE_DOC.exec(url.pathname);
    if ((doc_asked !== null) && (req.method === 'GET')) {
        await doc_send(res, route_param(doc_asked[1]));
        return;
    }
    if ((url.pathname === '/api/v1/streams') && (req.method === 'GET')) {
        streams_send(app, res, url.searchParams.get('base'));
        return;
    }
    const stream_asked = RE_STREAM.exec(url.pathname);
    if ((stream_asked !== null) && (req.method === 'GET')) {
        stream_send(app, res, stream_asked[1]);
        return;
    }
    if ((url.pathname === '/api/v1/config') && (req.method === 'GET')) {
        await config_send(app, res);
        return;
    }
    if ((url.pathname === '/api/v1/config/check') && (req.method === 'POST')) {
        await config_check(app, req, res);
        return;
    }
    if ((url.pathname === '/api/v1/config') && (req.method === 'POST')) {
        await config_save(app, req, res);
        return;
    }
    if ((url.pathname === '/api/v1/services') && (req.method === 'POST')) {
        await service_create(app, req, res);
        return;
    }
    if ((url.pathname === '/api/v1/apps') && (req.method === 'GET')) {
        apps_list_send(app, res, req.control_token);
        return;
    }
    if ((url.pathname === '/api/v1/apps') && (req.method === 'PUT')) {
        await apps_settings_update(app, req, res);
        return;
    }
    if ((url.pathname === '/api/v1/remotes') && (req.method === 'POST')) {
        await remote_create(app, req, res);
        return;
    }
    if ((url.pathname === '/api/v1/security') && (req.method === 'GET')) {
        send_json(res, 200, security_view(app, app.remotes.map(v => view_from_remote(v, Date.now(), app.config.logline)), Date.now()));
        return;
    }
    if ((url.pathname === '/api/v1/health/check') && (req.method === 'POST')) {
        // Check now: the look of each minute, at once, answered once it is done; asked while one
        // runs, the answer is that one's
        await problems_check(app);
        send_json(res, 200, {checked_at: app.health_seen.checked_at});
        return;
    }
    if ((url.pathname === '/api/v1/security/check') && (req.method === 'POST')) {
        // Check again: every connected machine now, but one being looked at already; the page
        // follows each look in its status
        security_check(app, true);
        send_json(res, 202, {checking: Array.from(app.security.running.keys())});
        return;
    }
    if ((url.pathname === '/api/v1/security/mend') && (req.method === 'POST')) {
        await handle_security_mend(app, req, res);
        return;
    }
    if ((url.pathname === '/api/v1/vulnerabilities/seen') && (req.method === 'POST')) {
        await handle_vulnerabilities_seen(app, req, res);
        return;
    }
    if ((url.pathname === '/api/v1/apt-upgrade') && (req.method === 'GET')) {
        handle_apt_all_read(app, res);
        return;
    }
    if ((url.pathname === '/api/v1/apt-upgrade') && (req.method === 'POST')) {
        await handle_apt_all(app, req, res);
        return;
    }
    if ((url.pathname === '/api/v1/apt-cancel') && (req.method === 'POST')) {
        await handle_apt_all_cancel(app, res);
        return;
    }
    if ((url.pathname === '/api/v1/addresses/ways') && (req.method === 'GET')) {
        send_json(res, 200, {ways: await address_ways_read(app)});
        return;
    }
    if ((url.pathname === '/api/v1/volumes') && (req.method === 'GET')) {
        send_json(res, 200, {volumes: volumes_of_app(app)});
        return;
    }
    if ((url.pathname === '/api/v1/secrets') && (req.method === 'GET')) {
        secrets_list(app, res);
        return;
    }
    if ((url.pathname === '/api/v1/skins') && (req.method === 'GET')) {
        send_json(res, 200, {skins: await skins_read(SKINS_ROOT)});
        return;
    }
    if ((url.pathname === '/api/v1/forwards') && (req.method === 'GET')) {
        await forwards_send(app, req, res);
        return;
    }
    if ((url.pathname === '/api/v1/boards') && (req.method === 'GET')) {
        await boards_send(app, req, res);
        return;
    }
    if ((url.pathname === '/api/v1/boards') && (req.method === 'PUT')) {
        await boards_put(app, req, res);
        return;
    }
    if ((url.pathname === '/api/v1/mounts') && (req.method === 'GET')) {
        await mounts_send(app, req, res);
        return;
    }
    if ((url.pathname === '/api/v1/mounts') && (req.method === 'PUT')) {
        await mounts_put(app, req, res);
        return;
    }
    if ((url.pathname === '/api/v1/forwards') && (req.method === 'PUT')) {
        await forwards_put(app, req, res);
        return;
    }
    if ((url.pathname === '/api/v1/logline') && (req.method === 'PUT')) {
        await logline_put(app, req, res);
        return;
    }
    if ((url.pathname === '/api/v1/logline/place') && (req.method === 'GET')) {
        await logline_place_answer(app, res);
        return;
    }
    if ((url.pathname === '/api/v1/logline/days') && (req.method === 'GET')) {
        await logline_days_answer(app, res);
        return;
    }
    if ((url.pathname === '/api/v1/logline/days/forget') && (req.method === 'POST')) {
        await logline_days_forget(app, req, res);
        return;
    }
    if ((url.pathname === '/api/v1/logline/update') && (req.method === 'POST')) {
        await logline_update_answer(app, res);
        return;
    }
    if ((url.pathname === '/api/v1/secrets') && (req.method === 'POST')) {
        await secrets_save(app, req, res);
        return;
    }
    if ((url.pathname === '/api/v1/join') && (req.method === 'POST')) {
        await join_save(app, req, res);
        return;
    }
    const remote_agent = RE_REMOTE_AGENT.exec(url.pathname);
    if ((remote_agent !== null) && (req.method === 'POST')) {
        await handle_agent_update(app, res, route_param(remote_agent[1]));
        return;
    }
    const remote_link_test = RE_REMOTE_LINK_TEST.exec(url.pathname);
    if ((remote_link_test !== null) && (req.method === 'POST')) {
        await handle_link_test(app, res, route_param(remote_link_test[1]));
        return;
    }
    const remote_kind_path = RE_REMOTE_KIND.exec(url.pathname);
    if ((remote_kind_path !== null) && (req.method === 'PUT')) {
        await remote_kind_put(app, req, res, route_param(remote_kind_path[1]));
        return;
    }
    const remote_logs = RE_REMOTE_LOGS.exec(url.pathname);
    if ((remote_logs !== null) && (req.method === 'PUT')) {
        await remote_logs_put(app, req, res, route_param(remote_logs[1]));
        return;
    }
    // The host's own door among a machine's files, not the File Manager module's
    const remote_fs_open = RE_REMOTE_FS_OPEN.exec(url.pathname);
    if (remote_fs_open !== null) {
        handle_fs_open(app, req, res, route_param(remote_fs_open[1]), remote_fs_open[2]);
        return;
    }
    // A module answers only what its manifest names; anything else is no door of it
    const mounted = module_mount_of(url.pathname);
    if ((mounted !== null) && (module_route(mounted.mount.manifest, req.method, mounted.tail) === null)) {
        send_json(res, 404, {error: `no such door: ${url.pathname}`});
        return;
    }
    const remote_docker = RE_REMOTE_DOCKER.exec(url.pathname);
    if (remote_docker !== null) {
        await handle_docker(app, req, res, route_param(remote_docker[1]), (remote_docker[2] === undefined) ? '' : remote_docker[2]);
        return;
    }
    const database_browse = RE_DATABASE_BROWSE.exec(url.pathname);
    if (database_browse !== null) {
        await handle_database_browse(app, req, res, url, route_param(database_browse[1]), route_param(database_browse[2]), (database_browse[3] === undefined) ? '' : database_browse[3]);
        return;
    }
    const sqlite_browse = RE_SQLITE_BROWSE.exec(url.pathname);
    if (sqlite_browse !== null) {
        await handle_sqlite_browse(app, req, res, url, route_param(sqlite_browse[1]), route_param(sqlite_browse[2]), (sqlite_browse[3] === undefined) ? '' : sqlite_browse[3]);
        return;
    }
    const remote_firewall = RE_REMOTE_FIREWALL.exec(url.pathname);
    if (remote_firewall !== null) {
        await handle_firewall(app, req, res, route_param(remote_firewall[1]), (remote_firewall[2] === undefined) ? '' : remote_firewall[2]);
        return;
    }
    const remote_volumes = RE_REMOTE_VOLUMES.exec(url.pathname);
    if (remote_volumes !== null) {
        await handle_volumes(app, req, res, route_param(remote_volumes[1]), (remote_volumes[2] === undefined) ? '' : remote_volumes[2]);
        return;
    }
    const transfers = RE_TRANSFERS.exec(url.pathname);
    if (transfers !== null) {
        await file_manager_transfers_serve(req, res, {queue: transfers_of(app), tail: (transfers[1] === undefined) ? '' : transfers[1], disk_known: v => (typeof v === 'string') && (app.remote_by_name[v] !== undefined)});
        return;
    }
    const remote_fs = RE_REMOTE_FS.exec(url.pathname);
    if (remote_fs !== null) {
        await handle_fs(app, req, res, route_param(remote_fs[1]), (remote_fs[2] === undefined) ? '' : remote_fs[2]);
        return;
    }
    const remote_processes = RE_REMOTE_PROCESSES.exec(url.pathname);
    if (remote_processes !== null) {
        await handle_machine_module(app, req, res, route_param(remote_processes[1]), ((remote_processes[2] === undefined) ? '' : remote_processes[2]), processes_serve, 'proc_list', 'the process list');
        return;
    }
    const remote_metrics = RE_REMOTE_METRICS.exec(url.pathname);
    if ((remote_metrics !== null) && (req.method === 'GET')) {
        await handle_remote_metrics(app, res, route_param(remote_metrics[1]), url.searchParams.get('range'));
        return;
    }
    const remote_restart = RE_REMOTE_RESTART.exec(url.pathname);
    if ((remote_restart !== null) && (req.method === 'GET')) {
        await handle_remote_restart_facts(app, res, route_param(remote_restart[1]));
        return;
    }
    if ((remote_restart !== null) && (req.method === 'POST')) {
        await handle_remote_restart(app, res, route_param(remote_restart[1]));
        return;
    }
    const remote_device_open = RE_REMOTE_DEVICE_OPEN.exec(url.pathname);
    if ((remote_device_open !== null) && (req.method === 'POST')) {
        await remote_device_open_answer(app, req, res, route_param(remote_device_open[1]));
        return;
    }
    const remote_uptime = RE_REMOTE_UPTIME.exec(url.pathname);
    if ((remote_uptime !== null) && (req.method === 'GET')) {
        await handle_remote_uptime(app, res, route_param(remote_uptime[1]), url.searchParams.get('days'));
        return;
    }
    const remote_hardware = RE_REMOTE_HARDWARE.exec(url.pathname);
    if ((remote_hardware !== null) && (req.method === 'GET')) {
        await remote_hardware_answer(app, res, route_param(remote_hardware[1]));
        return;
    }
    const remote_terminals = RE_REMOTE_TERMINALS.exec(url.pathname);
    if (remote_terminals !== null) {
        await handle_terminals(app, req, res, route_param(remote_terminals[1]), (remote_terminals[2] === undefined) ? '' : remote_terminals[2]);
        return;
    }
    const remote_ports = RE_REMOTE_PORTS.exec(url.pathname);
    if ((remote_ports !== null) && (req.method === 'GET')) {
        await handle_machine_read(app, res, route_param(remote_ports[1]), 'port_list', 'the port list');
        return;
    }
    const remote_vulnerabilities = RE_REMOTE_VULNERABILITIES.exec(url.pathname);
    if (remote_vulnerabilities !== null) {
        // The machine is not asked here: its CVEs are what its last Security look found
        await handle_machine_module(app, req, res, route_param(remote_vulnerabilities[1]), ((remote_vulnerabilities[2] === undefined) ? '' : remote_vulnerabilities[2]), vulnerabilities_serve, 'package_versions', 'the CVE check', function (remote) {
            return {read: async function () {
                const look = app.security.seen.get(remote.name);
                const view = vulnerabilities_view(app, remote.name, (look === undefined) ? undefined : look.vulnerabilities);
                return Object.assign({}, view, {items: (view.items === null) ? [] : view.items, commands: []});
            }};
        });
        return;
    }
    const remote_disks = RE_REMOTE_DISKS.exec(url.pathname);
    if (remote_disks !== null) {
        await handle_machine_module(app, req, res, route_param(remote_disks[1]), ((remote_disks[2] === undefined) ? '' : remote_disks[2]), disks_serve, 'disk_list', 'the disk list', function (remote) {
            return {usage: function (asked) {
                if (remote_can(remote, 'disk_usage') === false) {
                    throw Object.assign(new Error(`the agent on ${remote.name} is from before counting what takes a disk — its page says how it updates`), {status: 400});
                }
                return remote_call(app, remote, 'disk_usage', asked, DISK_USAGE_TIMEOUT_MS);
            }, usage_progress: function (asked) {
                if (remote_can(remote, 'disk_usage_live') === false) {
                    throw Object.assign(new Error(`the agent on ${remote.name} is from before a count that shows its folders as it goes`), {status: 400});
                }
                return remote_call(app, remote, 'disk_usage_progress', asked, MACHINE_READ_TIMEOUT_MS);
            }};
        });
        return;
    }
    const remote_packages = RE_REMOTE_PACKAGES.exec(url.pathname);
    if (remote_packages !== null) {
        await handle_packages(app, req, res, route_param(remote_packages[1]), (remote_packages[2] === undefined) ? '' : remote_packages[2]);
        return;
    }
    const remote_screenshot = RE_REMOTE_SCREENSHOT.exec(url.pathname);
    if ((remote_screenshot !== null) && (req.method === 'POST')) {
        await handle_screenshot(app, res, route_param(remote_screenshot[1]));
        return;
    }
    const remote_path = RE_REMOTE.exec(url.pathname);
    if ((remote_path !== null) && (req.method === 'PUT')) {
        await remote_update(app, req, res, route_param(remote_path[1]));
        return;
    }
    if ((remote_path !== null) && (req.method === 'DELETE')) {
        await remote_delete(app, req, res, route_param(remote_path[1]));
        return;
    }
    if ((url.pathname === '/api/v1/load-tests') && (req.method === 'POST')) {
        await load_test_create(app, req, res);
        return;
    }
    const load_test_log = RE_LOAD_TEST_LOG.exec(url.pathname);
    if ((load_test_log !== null) && (req.method === 'GET')) {
        await load_test_log_send(app, res, load_test_log[1]);
        return;
    }
    const load_test_do = RE_LOAD_TEST_DO.exec(url.pathname);
    if ((load_test_do !== null) && (req.method === 'POST')) {
        await load_test_act(app, res, route_param(load_test_do[1]), load_test_do[2]);
        return;
    }
    const load_test_path = RE_LOAD_TEST.exec(url.pathname);
    if ((load_test_path !== null) && (req.method === 'PUT')) {
        await load_test_update(app, req, res, route_param(load_test_path[1]));
        return;
    }
    if ((load_test_path !== null) && (req.method === 'DELETE')) {
        await load_test_delete(app, res, route_param(load_test_path[1]));
        return;
    }
    const service_lines_path = RE_SERVICE_LINES.exec(url.pathname);
    if ((service_lines_path !== null) && (req.method === 'GET')) {
        await service_lines_send(app, res, route_param(service_lines_path[1]), url.searchParams);
        return;
    }
    const service_github_path = RE_SERVICE_GITHUB.exec(url.pathname);
    if (service_github_path !== null) {
        await service_github_answer(app, req, res, route_param(service_github_path[1]));
        return;
    }
    const service_uptime_path = RE_SERVICE_UPTIME.exec(url.pathname);
    if ((service_uptime_path !== null) && (req.method === 'GET')) {
        await service_uptime_send(app, res, route_param(service_uptime_path[1]), url.searchParams);
        return;
    }
    const service_path = RE_SERVICE.exec(url.pathname);
    if ((service_path !== null) && (req.method === 'PUT')) {
        await service_update(app, req, res, route_param(service_path[1]));
        return;
    }
    if ((service_path !== null) && (req.method === 'DELETE')) {
        await service_delete(app, req, res, route_param(service_path[1]));
        return;
    }

    const action = RE_ACTION.exec(url.pathname);
    if (action !== null) {
        if (app_folder_refused(app, req, res, route_param(action[1]), action[2])) {
            return;
        }
        handle_action(app, req, res, route_param(action[1]), action[2]);
        return;
    }
    const move = RE_MOVE.exec(url.pathname);
    if (move !== null) {
        await service_move_route(app, req, res, url, route_param(move[1]), (move[2] === undefined) ? '' : move[2]);
        return;
    }
    const zip = RE_ZIP.exec(url.pathname);
    if (zip !== null) {
        await handle_zip(app, req, res, route_param(zip[1]));
        return;
    }
    if ((url.pathname === '/api/v1/walls') && (req.method === 'POST')) {
        await wall_create(app, req, res);
        return;
    }
    const apps = RE_APPS.exec(url.pathname);
    if ((apps !== null) && (req.method === 'DELETE')) {
        await app_folder_delete_answer(app, req, res, route_param(apps[1]));
        return;
    }
    if (apps !== null) {
        await handle_app_put(app, req, res, route_param(apps[1]));
        return;
    }
    const app_folder = RE_APP_FOLDER.exec(url.pathname);
    if (app_folder !== null) {
        await app_folder_put_answer(app, req, res, url, route_param(app_folder[1]));
        return;
    }
    const app_env = RE_APP_ENV.exec(url.pathname);
    if (app_env !== null) {
        await app_env_put_answer(app, req, res, route_param(app_env[1]));
        return;
    }
    const app_socket = RE_APP_SOCKET.exec(url.pathname);
    if (app_socket !== null) {
        await handle_app_socket(app, req, res, route_param(app_socket[1]));
        return;
    }
    const app_php = RE_APP_PHP.exec(url.pathname);
    if (app_php !== null) {
        await handle_app_php(app, req, res, url, route_param(app_php[1]));
        return;
    }
    const app_file_browser = RE_APP_FILE_BROWSER.exec(url.pathname);
    if (app_file_browser !== null) {
        await handle_app_file_browser(app, req, res, route_param(app_file_browser[1]));
        return;
    }
    const app_github = RE_APP_GITHUB.exec(url.pathname);
    if (app_github !== null) {
        await handle_app_github(app, req, res, route_param(app_github[1]));
        return;
    }
    if (await handle_logline_viewer(app, req, res, url)) {
        return;
    }
    // The page answers to every address that is not a file, so a door that does not exist has
    // to say so before that: a caller asking for JSON is owed JSON, not a page.
    if (url.pathname.startsWith('/api/')) {
        send_json(res, 404, {error: `no such door: ${url.pathname}`});
        return;
    }
    // The looks of the page: /skins/<name>/skin.css and whatever else a skin carries. The
    // address is cut down to a path inside the skins folder; the folder guard of
    // serve_static_file keeps it there.
    if (url.pathname.startsWith('/skins/')) {
        await serve_static_file(app, SKINS_SITE, {url: req.url.slice('/skins'.length), method: req.method, headers: req.headers}, res, '/skins');
        return;
    }
    // A module's component and styles: /modules/<name>/<file>, from that module's own folder
    const module_name = RE_MODULE.exec(url.pathname);
    // A name every object has (`__proto__`, `constructor`) is no module's: the table is asked
    // for its own names alone
    if ((module_name !== null) && Object.hasOwn(MODULE_SITES, module_name[1])) {
        const mount = `/modules/${module_name[1]}`;
        await serve_static_file(app, MODULE_SITES[module_name[1]], {url: req.url.slice(mount.length), method: req.method, headers: req.headers}, res, mount);
        return;
    }

    // An address of Apps, a page Services took in, leads to where that is now
    const moved = apps_path_now(url.pathname);
    if (moved !== null) {
        res.writeHead(302, {location: moved, 'cache-control': 'no-store'});
        res.end();
        return;
    }
    // An address of the page's is the page, dots in it and all: /networking/echo.example.com
    if (page_known(app, url.pathname)) {
        await serve_static_file(app, CONTROL_SITE, {url: '/', method: req.method, headers: req.headers}, res);
        return;
    }
    if (path.extname(url.pathname) === '') {
        const missing = page_missing(app, url.pathname);
        render_error_page(res, 404, 'No such page', missing.said, {home: true, list: missing.list});
        return;
    }
    await serve_static_file(app, CONTROL_SITE, req, res);
}

// What is not at an address of the page's, in words, and the list it would be on, for the way
// back: a service, a machine or a database server that went, or never was. Anywhere else the
// address itself, and no list
function page_missing(app, pathname)
{
    const [, list, name] = pathname.split('/');
    const found = Object.hasOwn(PAGE_LISTS, list) ? PAGE_LISTS[list] : null;
    if (found === null) {
        return {said: pathname, list: null};
    }
    const said = ((name === 'new') || found.has(app, name)) ? pathname : `No ${found.one} is called ${name}: it was removed or renamed, or never was`;
    return {said, list: {name: found.name, href: `/${list}`}};
}

// Whether the page has something to show at this address — the same reading of it the page
// itself makes, asked here so that a wrong address is answered as one
function page_known(app, pathname)
{
    let parts;
    try {
        parts = pathname.split('/').filter(v => v !== '').map(v => route_param(v));
    }
    catch {
        return false;
    }
    if (parts.length === 0) {
        return true;
    }
    if (parts.length === 1) {
        return PAGE_PANES.includes(parts[0]);
    }
    if (Object.hasOwn(PANE_UNDER, parts[0])) {
        return under_known(PANE_UNDER[parts[0]], parts.slice(1));
    }
    if ((parts[0] === 'remotes') && (parts.length > 3) && Object.hasOwn(REMOTE_TAB_UNDER, parts[2])) {
        return (app.remote_by_name[parts[1]] !== undefined) && under_known(REMOTE_TAB_UNDER[parts[2]], parts.slice(3));
    }
    if ((parts[0] === 'services') && (parts.length > 3) && Object.hasOwn(SERVICE_TAB_UNDER, parts[2])) {
        return (app.service_by_name[parts[1]] !== undefined) && under_known(SERVICE_TAB_UNDER[parts[2]], parts.slice(3));
    }

    // A database's data, browsed, /databases/<server>/<database>/browse, and a SQLite file's of a
    // machine, /remotes/<name>/files/browse?path=<file>; under either, a row's page
    const database = (parts[0] === 'databases') && databases_read(app).servers.some(v => v.name === parts[1]) && RE_DATABASE_SHOWN.test(parts[2]);
    const file = (parts[0] === 'remotes') && (app.remote_by_name[parts[1]] !== undefined) && (parts[2] === 'files');
    if ((database || file) && (parts[3] === 'browse')) {
        return (parts.length === 4) || under_known(BROWSE_UNDER, parts.slice(4));
    }

    // What a database's page opens: /databases/<server>/<database>/give, the apps to give it to
    if (database && (parts[3] === 'give')) {
        return (parts.length === 4);
    }

    // A machine asked to restart from Updates, which has no tabs: /remotes/updates/restart/<name>
    if ((parts[0] === 'remotes') && (parts[1] === 'updates') && (parts[2] === 'restart')) {
        return (parts.length === 4) && (app.remote_by_name[parts[3]] !== undefined);
    }

    // A machine's Shell tab names the terminal open in it: /remotes/<name>/shell/<terminal>
    if (parts.length === 4) {
        return (parts[0] === 'remotes') && (app.remote_by_name[parts[1]] !== undefined) && (parts[2] === 'shell') && term_name_valid(parts[3]);
    }
    if (parts.length > 3) {
        return false;
    }
    if ((parts[0] === 'services') && (parts[1] === 'new')) {
        return (parts[2] === undefined) || SERVICE_FORMS.includes(parts[2]);
    }
    if (parts[0] === 'services') {
        // Its Move to another machine is a page under it, and no tab
        return (app.service_by_name[parts[1]] !== undefined) && ((parts[2] === undefined) || SERVICE_TABS.includes(parts[2]) || (parts[2] === 'move'));
    }
    if (parts[0] === 'remotes') {
        // Updates, a page of its own under Remotes, with no tabs
        if ((parts[1] === 'updates') && (parts[2] === undefined)) {
            return true;
        }
        const named = (parts[1] === 'new') || (app.remote_by_name[parts[1]] !== undefined);
        return named && ((parts[2] === undefined) || REMOTE_TABS.includes(parts[2]));
    }
    // New database, a database server, one database in it: /databases/<server>/<database>, a
    // name as its server says it, which serviceman does not keep
    if (parts[0] === 'databases') {
        if ((parts[1] === 'new') && (parts[2] === undefined)) {
            return true;
        }
        const named = databases_read(app).servers.some(v => v.name === parts[1]);
        return named && ((parts[2] === undefined) || RE_DATABASE_SHOWN.test(parts[2]));
    }
    return false;
}

// Whether these parts of an address, after the page's own, are one of the shapes that page has
function under_known(shapes, parts)
{
    return shapes.map(v => v.split('/')).some(v => (v.length === parts.length) && v.every((step, i) => (step === '*') || (step === parts[i])));
}

// A stranger hears what a stranger hears anywhere else: nothing answers on that address
function control_refuse(app, req, res)
{
    log_event(app, 'control_refused', {client: req.socket.remoteAddress, host: req.headers.host, method: req.method, path: url_logged(req.url), reason: 'not_this_machine'});
    render_error_page(res, 404, 'No service answers on this address', `${req.headers.host || 'the request carries no Host header'}${req.url}`);
}

function cross_site_refuse(app, req, res)
{
    log_event(app, 'control_cross_site_refused', {client: req.socket.remoteAddress, origin: req.headers.origin, site: req.headers['sec-fetch-site'], method: req.method, path: url_logged(req.url)});
    send_json(res, 403, {error: 'a change comes from the control page itself, not from another site'});
}

// POST /api/v1/remotes/<name>/agent-update
// The agent on that machine, fetched again now instead of when the clock next comes round.
// The file goes with the ask, so a machine whose agent the installer did not put there — a
// container above all — can take it too.
// POST /api/v1/remotes/<name>/link-test
// The machine's link, measured: about twenty seconds of bytes both ways, a quick call timed all
// the while, and what both ends' networks dropped and sent again (link_test). One at a time
// for a machine: two at once would measure each other.
async function handle_link_test(app, res, name)
{
    const remote = app.remote_by_name[name];
    if (remote === undefined) {
        send_json(res, 404, {error: `no remote named ${JSON.stringify(name)}`});
        return;
    }
    if (remote.state.phase !== 'online') {
        send_json(res, 409, {error: `${name} is not connected`});
        return;
    }
    if (remote_can(remote, 'net_test') === false) {
        send_json(res, 400, {error: `the agent on ${name} is from before the link test — its page says how it updates`, old_agent: true});
        return;
    }
    if (remote.state.link_test_running === true) {
        send_json(res, 409, {error: `a test of the link to ${name} is running already`});
        return;
    }
    remote.state.link_test_running = true;
    log_event(app, 'link_test_begin', {remote: remote.name});
    try {
        const result = await link_test(app, remote);
        const summary = link_test.summary(result);
        log_event(app, 'link_test_end_ok', link_test_words(remote, summary));
        send_json(res, 200, Object.assign({summary}, result));
    }
    catch (error) {
        log_event(app, 'link_test_end_error', {remote: remote.name, reason: error.message});
        send_json(res, 502, {error: error.message});
    }
    finally {
        remote.state.link_test_running = false;
    }
}

// The summary of a link test in the words of its log line: speeds and times written as a
// person reads them, the counters as numbers
function link_test_words(remote, summary)
{
    return {
        remote: remote.name,
        idle: time_words(summary.idle_ms),
        down: `${format_bytes(summary.down_bps)}/s`,
        down_wait: time_words(summary.down_wait_ms),
        down_stood: time_words(summary.down_stood_ms),
        up: `${format_bytes(summary.up_bps)}/s`,
        up_wait: time_words(summary.up_wait_ms),
        up_stood: time_words(summary.up_stood_ms),
        drops_here: summary.drops_here,
        drops_there: summary.drops_there,
        resends_here: summary.resends_here,
        resends_there: summary.resends_there,
    };
}

// A round trip of 61 ms is not "0s"
function time_words(ms)
{
    return (ms < 1000) ? `${ms}ms` : format_duration_ms(ms);
}

async function handle_agent_update(app, res, name)
{
    const remote = app.remote_by_name[name];
    if (remote === undefined) {
        send_json(res, 404, {error: `no remote named ${JSON.stringify(name)}`});
        return;
    }
    if (remote.state.phase !== 'online') {
        send_json(res, 409, {error: `${name} is not connected`});
        return;
    }
    remote.state.update_asked_at = Date.now();
    remote.state.update_asked_build = remote.state.agent_built;
    log_event(app, 'remote_update_asked', {remote: remote.name, running: remote.state.agent_built, serving: agent_bundle.built_at(), asked: 'by hand'});
    try {
        const answer = await remote_update_call(app, remote);
        if (answer.started === false) {
            remote.state.update_refused = answer.reason;
            log_event(app, 'remote_update_refused', {remote: remote.name, reason: answer.reason});
            send_json(res, 502, {error: answer.reason});
            return;
        }
        send_json(res, 200, {started: true});
    }
    catch (error) {
        remote.state.update_refused = error.message;
        log_event(app, 'remote_update_refused', {remote: remote.name, reason: error.message});
        send_json(res, 502, {error: error.message});
    }
}

// GET /api/v1/modules
// What every module holds and does, and where: its kinds of items, the commands on them, the
// doors that are neither, and the rights a token may be given of it. The manifests as they
// are, each with the base it is mounted at.
function modules_send(res)
{
    send_json(res, 200, {modules: module_mount_of.MODULE_MOUNTS.map(v => Object.assign({base: v.base}, v.manifest))});
}

// GET /api/v1/docs/<at>
// One doc of the page's Documentation, drawn: the topic of a section or a doc README.md lists
async function doc_send(res, at)
{
    const doc = await doc_read(at);
    if (doc === null) {
        send_json(res, 404, {error: `no doc is at ${at}`});
        return;
    }
    send_json(res, 200, doc);
}

// GET /api/v1/streams (query: base)
// The streams of lines kept now, running or ended a little while ago; with `base`, those of one
// module of one machine, which is how its page finds again what it was showing after a reload
function streams_send(app, res, base)
{
    const items = Array.from(streams_of(app).values()).filter(v => (v.kind === 'lines') && ((base === null) || (v.base === base)));
    send_json(res, 200, {items: items.map(v => ({id: v.id, url: v.url, title: v.title, base: v.base, command: v.command, item: v.item, started_at: v.started_at, ended_at: v.ended_at, state: v.state}))});
}

// GET /api/v1/streams/<id>
// One stream, from its first line kept, then as it goes; one that goes both ways is joined
// over a WebSocket at this address instead (handle_control_upgrade)
function stream_send(app, res, id)
{
    const stream = streams_of(app).get(id);
    if (stream === undefined) {
        send_json(res, 404, {error: `no stream ${id}: it ended over ten minutes ago, or serviceman restarted since`});
        return;
    }
    if (stream.kind === 'both') {
        send_json(res, 400, {error: 'this stream goes both ways: it is joined over a WebSocket at this address'});
        return;
    }
    stream_read(stream, res);
}

// GET /api/v1/remotes/<name>/ports
// What that machine is listening on, read when asked and kept nowhere: the agent runs ss over
// there as its own user, and what comes back is what that user may see.
async function handle_machine_read(app, res, name, method, what)
{
    const remote = app.remote_by_name[name];
    if (remote === undefined) {
        send_json(res, 404, {error: `no remote named ${JSON.stringify(name)}`});
        return;
    }
    if (remote.state.phase !== 'online') {
        send_json(res, 409, {error: `${name} is not connected`});
        return;
    }
    if (remote_can(remote, method) === false) {
        send_json(res, 400, {error: `the agent on ${name} is from before ${what} — its page says how it updates`});
        return;
    }
    try {
        const answer = await remote_call(app, remote, method, {}, MACHINE_READ_TIMEOUT_MS);
        send_json(res, 200, answer);
    }
    catch (error) {
        send_json(res, 502, {error: error.message});
    }
}

// GET /api/v1/remotes/<name>/processes
// GET /api/v1/remotes/<name>/vulnerabilities
// GET /api/v1/remotes/<name>/disks
// GET /api/v1/remotes/<name>/disks/usage (query)
// GET /api/v1/remotes/<name>/disks/usage/progress (query)
// What is running on that machine and its disks, through the Processes and Disks modules: the
// doors are the module's, and its read is the agent running ps or df over there as its own
// user, so what comes back is what that user may see. The refusals are this host's own.
// more(remote): what else the module is given beside read, as its serve takes it
async function handle_machine_module(app, req, res, name, tail, serve, method, what, more)
{
    const remote = app.remote_by_name[name];
    if (remote === undefined) {
        send_json(res, 404, {error: `no remote named ${JSON.stringify(name)}`});
        return;
    }
    if (remote.state.phase !== 'online') {
        send_json(res, 409, {error: `${name} is not connected`});
        return;
    }
    if (remote_can(remote, method) === false) {
        send_json(res, 400, {error: `the agent on ${name} is from before ${what} — its page says how it updates`});
        return;
    }
    await serve(req, res, Object.assign({
        read: () => remote_call(app, remote, method, {}, MACHINE_READ_TIMEOUT_MS),
        tail,
    }, (more === undefined) ? {} : more(remote)));
}

// GET <name>.fs.<control host>/<path> (query, header:cookie)
// A machine's files under their own name, one folder at a time. The owner's cookie opens
// nothing here: a page among those files runs in this origin, and with the cookie it read
// every file of its machine. What opens a path is a grant (fs_grant_make): given by the
// control page for the file opened from the File Manager (handle_fs_open), brought here once
// in the address, and kept as a cookie of that folder alone. The machine's agent keeps the
// reading within the folder, links too. The owner's token in a header is no page's to send,
// and reads the whole disk as before.
async function fs_host_answer(app, req, res, url, name)
{
    const asked = path_decoded(url.pathname);
    if (asked === null) {
        render_error_page(res, 400, 'This address names no file', `${name}.fs${url.pathname}`);
        return;
    }
    const given = url.searchParams.get('grant');
    if (given !== null) {
        const opened = fs_grant_read(app, given);
        if ((opened === null) || (fs_grant_covers(opened, name, asked) === false)) {
            fs_host_refuse(app, req, res, name);
            return;
        }
        // The address's grant lasts a minute, long enough to get here; the cookie's an hour,
        // for the folder alone, never read by a script and never sent by another site
        const dir = path.posix.dirname(path.posix.normalize(asked));
        const cookie_path = (opened.kind === 'file') ? path_encoded(path.posix.normalize(asked)) : `${path_encoded(dir)}/`;
        const kept = fs_grant_make(app, {remote: opened.remote, path: opened.path, kind: opened.kind, until: Date.now() + FS_GRANT_MS});
        res.writeHead(302, {
            'location': url.pathname,
            'set-cookie': `${fs_grant_of.COOKIE}=${kept}; Path=${cookie_path}; Max-Age=${FS_GRANT_MS/1000}; HttpOnly; SameSite=Strict${request_secure(req) ? '; Secure' : ''}`,
            'cache-control': 'no-store',
        });
        res.end();
        return;
    }
    if (owner_by_header(app, req)) {
        await handle_fs(app, req, res, name, `/file${url.pathname}`);
        return;
    }
    const grant = fs_grant_of(app, req, name, asked);
    if (grant === null) {
        fs_host_refuse(app, req, res, name);
        return;
    }
    await handle_fs(app, req, res, name, `/file${url.pathname}`, [(grant.kind === 'folder') ? grant.path : path.posix.dirname(grant.path)]);
}

function fs_host_refuse(app, req, res, name)
{
    log_event(app, 'control_token_refused', {client: req.socket.remoteAddress, method: req.method, host: req.headers.host, path: url_logged(req.url), reason: 'no_grant'});
    render_error_page(res, 403, 'Open it from the File Manager', `The files of ${name} open here one folder at a time, for an hour: open the file again from the machine's File Manager tab on the control page`);
}

// GET /api/v1/remotes/<name>/fs/open/<path>
// A file of a machine opened in a tab as itself: the way to its address under the machine's
// own name, with a grant for what it needs and no more. A page (.html, .svg) is granted its
// folder, so it finds its style.css one name over; any other file, itself alone. The owner's
// alone to ask, and from the control page itself: asked by a page on a sibling name, it would
// hand that page a folder of its choosing.
function handle_fs_open(app, req, res, name, tail)
{
    if ((req.method !== 'GET') && (req.method !== 'HEAD')) {
        send_json(res, 405, {error: 'a file is opened with GET'});
        return;
    }
    if (control_same_origin(req) === false) {
        cross_site_refuse(app, req, res);
        return;
    }
    if (req.control_token !== undefined) {
        send_json(res, 403, {error: 'a file opens under its machine\'s own name for the owner alone: an agent\'s token reads it at fs/file'});
        return;
    }
    if (app.remote_by_name[name] === undefined) {
        send_json(res, 404, {error: `no remote named ${JSON.stringify(name)}`});
        return;
    }
    const asked = path_decoded(tail);
    if ((asked === null) || (app.config.control.host === null) || name.includes('.')) {
        send_json(res, 400, {error: (asked === null) ? 'the path is percent-encoded UTF-8' : `the files of ${name} have no name of their own here: open the file at fs/file`});
        return;
    }
    const full = path.posix.normalize(asked);
    const dir = path.posix.dirname(full);
    const grant = (RE_PAGE_FILE.test(full) && (dir !== '/')) ? {kind: 'folder', path: dir} : {kind: 'file', path: full};
    const text = fs_grant_make(app, {remote: name, path: grant.path, kind: grant.kind, until: Date.now() + FS_GRANT_OPEN_MS});
    const port = /:\d+$/.exec(String(req.headers.host || ''));
    res.writeHead(302, {
        'location': `${request_secure(req) ? 'https' : 'http'}://${name}.fs.${app.config.control.host}${(port === null) ? '' : port[0]}${path_encoded(full)}?grant=${text}`,
        'cache-control': 'no-store',
    });
    res.end();
}

// The owner's token in a header, which no page sends by itself; the page's cookie is not asked
function owner_by_header(app, req)
{
    const auth = req.headers.authorization;
    if ((typeof auth !== 'string') || (/^Bearer\s+\S+$/i.test(auth) === false)) {
        return false;
    }
    const caller = control_caller(app, req);
    return (caller !== null) && caller.owner;
}

// Whether the browser came over https: this door's own, or a TLS front's in front of it
function request_secure(req)
{
    return (req.socket.encrypted === true) || (String((req.headers['x-forwarded-proto'] === undefined) ? '' : req.headers['x-forwarded-proto']).split(',')[0].trim() === 'https');
}

// A disk path as an address's path, each name encoded and the slashes kept; and back, null
// when its percent signs spell no text
function path_encoded(text)
{
    return text.split('/').map(v => encodeURIComponent(v)).join('/');
}

function path_decoded(text)
{
    try {
        return decodeURIComponent(text);
    }
    catch {
        return null;
    }
}

// GET /api/v1/remotes/<name>/fs (query)
// GET /api/v1/remotes/<name>/fs/file/<path> (header:range)
// GET /api/v1/remotes/<name>/fs/tar (query)
// GET /api/v1/remotes/<name>/fs/watch (query)
// GET /api/v1/remotes/<name>/fs/room (query)
// POST /api/v1/remotes/<name>/fs/rename (body)
// POST /api/v1/remotes/<name>/fs/delete (body)
// POST /api/v1/remotes/<name>/fs/mkdir (body)
// POST /api/v1/remotes/<name>/fs/upload (body, query)
// POST /api/v1/remotes/<name>/fs/upload/tar (body, query)
// One machine's files, through the File Manager module: the doors are the module's, the
// machine is asked over the link its agent dialled. The refusals are this host's own.
// `granted`, when given, is the folders the asker is kept within (fs_host_answer).
async function handle_fs(app, req, res, name, tail, granted)
{
    const remote = app.remote_by_name[name];
    if (remote === undefined) {
        send_json(res, 404, {error: `no remote named ${JSON.stringify(name)}`});
        return;
    }
    if (remote.state.phase !== 'online') {
        send_json(res, 409, {error: `${name} is not connected`});
        return;
    }
    // Many files in one tar need an agent that reads one; the page hears 501 and sends them apart
    if ((tail === '/upload/tar') && (remote_can(remote, 'tar_put') === false)) {
        send_json(res, 501, {error: `the agent on ${name} is from before files come in one tar — its page says how it updates`});
        return;
    }
    // A file in parts needs an agent that keeps parts; the page hears 501 and sends it whole
    if (tail.startsWith('/upload/') && (remote_can(remote, 'file_parts') === false)) {
        send_json(res, 501, {error: `the agent on ${name} is from before files in parts — its page says how it updates`});
        return;
    }
    if (((tail === '') || (tail === '/')) && (new URL(req.url, 'http://serviceman.invalid').searchParams.get('tree') === '1') && (remote_can(remote, 'fs_tree_typed') === false)) {
        send_json(res, 400, {error: `the agent on ${name} is from before a whole tree is listed by type — its page says how it updates`});
        return;
    }
    // Nor can an agent from before the room is said: the page hears 501 and uploads unchecked
    if ((tail === '/room') && (remote_can(remote, 'fs_room') === false)) {
        send_json(res, 501, {error: `the agent on ${name} is from before a disk says its room — its page says how it updates`});
        return;
    }
    if ((tail === '/watch') && (remote_can(remote, 'fs_watch') === false)) {
        send_json(res, 400, {error: `the agent on ${name} is from before folders are watched — its page says how it updates`});
        return;
    }
    // A copy rides the files lane, which agents had before they could read a folder
    if (tail === '/upload') {
        if (remote_can(remote, 'files') === false) {
            send_json(res, 400, {error: `the agent on ${name} is from before files are copied — its page says how it updates`});
            return;
        }
    }
    else if (remote_can(remote, 'fs_list') === false) {
        send_json(res, 400, {error: `the agent on ${name} is from before the file manager — its page says how it updates`});
        return;
    }
    // An agent's token is kept within its folders by the machine's agent, which an older one cannot
    const token = req.control_token;
    if ((token !== undefined) && ((Array.isArray(token.folders) === false) || (token.folders.length === 0))) {
        send_json(res, 403, {error: `the token ${JSON.stringify(token.label)} names no folder for its files`});
        return;
    }
    // So is a page opened under the machine's own name, within the folder its grant names
    const root = (granted !== undefined) ? granted : ((token === undefined) ? undefined : token.folders);
    if ((root !== undefined) && (remote_can(remote, 'fs_root') === false)) {
        send_json(res, 409, {error: `the agent on ${name} is from before a token is kept within its folder — its page says how it updates`});
        return;
    }
    await file_manager_serve(req, res, {
        disk: remote_disk(app, remote, (root === undefined) ? undefined : {root}),
        tail,
        name: remote.name,
        // A file opened under the machine's own name has an origin of its own; one opened on
        // the control origin runs as nobody
        sandbox: (fs_host_of(app, req) === null),
        log: function (event, fields) {
            log_event(app, event, Object.assign({remote: remote.name}, fields));
        },
    });
}

// GET /api/v1/remotes/<name>/docker/containers
// POST /api/v1/remotes/<name>/docker/containers/<id>/<start|stop|restart>
// POST /api/v1/remotes/<name>/docker/projects/<project>/<update|recreate>
// GET /api/v1/remotes/<name>/docker/containers/<id>/fs… (the File Manager's API)
// One machine's docker, through the Docker module: the engine over the link to its socket,
// compose as the agent's docker command. A container serviceman runs is shown, not touched:
// its service starts and stops it.
async function handle_docker(app, req, res, name, tail)
{
    const remote = app.remote_by_name[name];
    if (remote === undefined) {
        send_json(res, 404, {error: `no remote named ${JSON.stringify(name)}`});
        return;
    }
    if (remote.state.phase !== 'online') {
        send_json(res, 409, {error: `${name} is not connected`});
        return;
    }
    let connect;
    try {
        connect = docker_exec_connect(app, remote);
    }
    catch {
        send_json(res, 409, {error: `docker on ${name} has no socket its agent can reach`});
        return;
    }
    // A container's files: the File Manager's API, over a disk the Docker module makes of it
    const files = RE_CONTAINER_FS.exec(tail);
    if (files !== null) {
        await file_manager_serve(req, res, {
            disk: container_disk(connect, files[1]),
            tail: (files[2] === undefined) ? '' : files[2],
            name: files[1].slice(0, 12),
            // A container's files open on the control origin, and a hostile image's page in
            // them would run as the owner: sandboxed, it runs as nobody
            sandbox: true,
            log: function (event, fields) {
                log_event(app, event, Object.assign({remote: remote.name, container: files[1].slice(0, 12)}, fields));
            },
        });
        return;
    }
    await docker_serve(req, res, {
        connect,
        run: (argv, said) => docker_shell_said(app, remote, argv, said),
        stream: v => stream_open(app, {title: v, base: `/api/v1/remotes/${encodeURIComponent(remote.name)}/docker`}),
        tail,
        own: v => v.startsWith('serviceman-'),
        // The containers' logs and the projects' folders, counted as the Disks tab counts: as
        // root where the machine has its root half
        du: function (folder) {
            if (remote_can(remote, 'disk_usage') === false) {
                throw new Error(`the agent on ${remote.name} is from before counting folders — its page says how it updates`);
            }
            return remote_call(app, remote, 'disk_usage', {path: folder}, DISK_USAGE_TIMEOUT_MS);
        },
        log: function (event, fields) {
            log_event(app, event, Object.assign({remote: remote.name}, fields));
        },
    });
}

// GET /api/v1/remotes/<name>/firewall
// GET /api/v1/remotes/<name>/firewall/ports
// POST /api/v1/remotes/<name>/firewall/rules (body)
// POST /api/v1/remotes/<name>/firewall/rules/delete (body)
// POST /api/v1/remotes/<name>/firewall/<enable|disable>
// One machine's firewall and the ports it listens on, through the Firewall module: ufw is run
// as root by the machine's root half, or with sudo -n where it has none, and the ports are the
// same list the agent reads for every page
async function handle_firewall(app, req, res, name, tail)
{
    const remote = app.remote_by_name[name];
    if (remote === undefined) {
        send_json(res, 404, {error: `no remote named ${JSON.stringify(name)}`});
        return;
    }
    if (remote.state.phase !== 'online') {
        send_json(res, 409, {error: `${name} is not connected`});
        return;
    }
    if (remote_can(remote, 'ufw') === false) {
        send_json(res, 400, {error: `the agent on ${name} is from before the firewall — its page says how it updates`});
        return;
    }
    function ports_read() {
        return remote_call(app, remote, 'port_list', {}, MACHINE_READ_TIMEOUT_MS);
    }
    await firewall_serve(req, res, {
        run: v => remote_call(app, remote, 'ufw', {argv: v}, UFW_TIMEOUT_MS),
        // An agent from before the port list has none to give; the module says so
        ports: remote_can(remote, 'port_list') ? ports_read : undefined,
        tail,
        log: function (event, fields) {
            log_event(app, event, Object.assign({remote: remote.name}, fields));
        },
    });
}

// GET /api/v1/remotes/<name>/volumes
// POST /api/v1/remotes/<name>/volumes (body)
// POST /api/v1/remotes/<name>/volumes/<volume>/<open|close|grow> (body)
// One machine's encrypted volumes, through the Volumes module: the machine's root half does the
// work. A key comes only from this machine or over TLS, and is never logged.
async function handle_volumes(app, req, res, name, tail)
{
    const remote = app.remote_by_name[name];
    if (remote === undefined) {
        send_json(res, 404, {error: `no remote named ${JSON.stringify(name)}`});
        return;
    }
    if (remote.state.phase !== 'online') {
        send_json(res, 409, {error: `${name} is not connected`});
        return;
    }
    if (remote_can(remote, 'volumes') === false) {
        send_json(res, 400, {error: `the agent on ${name} is from before volumes — its page says how it updates`});
        return;
    }
    await volumes_serve(req, res, {
        call: v => remote_call(app, remote, 'volume', v, VOLUME_TIMEOUT_MS),
        key_safe: from_this_machine(req) || from_loopback_page(req) || (req.socket.encrypted === true),
        tail,
        log: function (event, fields) {
            log_event(app, event, Object.assign({remote: remote.name}, fields));
        },
    });
}

// The copies between machines, made when serviceman starts (index.js): the ones it was stopped in
// the middle of go on then, from what is kept of them in the state dir. A machine is a disk
// while it is connected with an agent that keeps parts; until then a copy to or from it waits.
// A folder's copy is written through that disk kept within a folder (`within`: the folder the
// copy makes, and the one copied into for the folder itself), by the machine's own agent, as a
// token is kept within its folders: the machine copied from says every name of the copy, and
// none of them, nor a link already there, may take a write out of that folder. An agent from
// before it takes no folder, and the copy says so.
function transfers_of(app)
{
    if (app.transfers === undefined) {
        app.transfers = transfer_queue({
            store: transfer_store(path.resolve(app.state_dir, 'transfers'), function (event, fields) {
                log_event(app, event, fields);
            }),
            disk_of: function (name, within) {
                const remote = app.remote_by_name[name];
                if ((remote === undefined) || (remote.state.phase !== 'online') || (remote_can(remote, 'file_parts') === false)) {
                    return null;
                }
                if (within === undefined) {
                    return remote_disk(app, remote);
                }
                if (remote_can(remote, 'fs_root') === false) {
                    throw new Error(`the agent on ${name} is from before a folder's copy is kept within its folder — its page says how it updates`);
                }
                return remote_disk(app, remote, {root: [within]});
            },
            straight_of: function (from, to) {
                return copy_straight_of(app, from, to);
            },
            log: function (event, fields) {
                log_event(app, event, fields);
            },
        });
    }
    return app.transfers;
}

// GET /api/v1/remotes/<name>/packages
// POST /api/v1/remotes/<name>/packages/upgrade
// GET /api/v1/remotes/<name>/packages/upgrade
// POST /api/v1/remotes/<name>/packages/cancel
// One machine's packages, through the Packages module: the list is read when asked, the agent
// running dpkg over there as its own user. Installing what waits, and stopping it again, are
// both by hand, from the machine's page; nothing here runs on a clock, and one that waits for
// its turn among several machines is started now when asked here. The run outlives the request
// by minutes, so it is kept on the remote's state and read back, even once the machine is gone.
async function handle_packages(app, req, res, name, tail)
{
    const remote = app.remote_by_name[name];
    if (remote === undefined) {
        send_json(res, 404, {error: `no remote named ${JSON.stringify(name)}`});
        return;
    }
    await packages_serve(req, res, {
        read: function () {
            machine_refuse(remote, 'package_list', 'the package list');
            return remote_call(app, remote, 'package_list', {}, MACHINE_READ_TIMEOUT_MS);
        },
        upgrade: function () {
            machine_refuse(remote, 'apt', 'installing updates');
            if (remote.state.apt.phase === 'running') {
                throw status_error(409, `an upgrade is already running on ${name}`);
            }
            apt_run(app, remote).catch(function (error) {
                log_event(app, 'apt_containers_error', {remote: remote.name, reason: error.message});
            });
            // The run is set before its first wait: its stream is known already
            return {started: true, stream: remote.state.apt.stream, url: remote.state.apt.url};
        },
        run: () => remote.state.apt,
        cancel: function () {
            machine_refuse(remote, 'apt', 'installing updates');
            return apt_cancel(app, remote);
        },
        tail,
    });
}

// A machine away, or with an agent from before what is asked, is refused with what to do
function machine_refuse(remote, method, what)
{
    if (remote.state.phase !== 'online') {
        throw status_error(409, `${remote.name} is not connected`);
    }
    if (remote_can(remote, method) === false) {
        throw status_error(400, `the agent on ${remote.name} is from before ${what} — its page says how it updates`);
    }
}

// GET /api/v1/apt-upgrade
// How the last upgrade of several machines at once is going: a row per machine, its last line
// rather than all of them, for a list read every second
function handle_apt_all_read(app, res)
{
    const batch = app.apt_all;
    if (batch === null) {
        send_json(res, 200, {batch: null});
        return;
    }
    const rows = [];
    for (const name of batch.remotes) {
        const remote = app.remote_by_name[name];
        if (remote === undefined) {
            continue;
        }
        const run = remote.state.apt;
        const updates = (remote.state.stats === null) ? null : (remote.state.stats.updates || null);
        rows.push({
            name,
            title: remote.title || name,
            phase: run.phase,
            lines: run.lines.length,
            last_line: (run.lines.length === 0) ? null : run.lines[run.lines.length - 1],
            error: run.error,
            containers: (run.containers === null) ? null : {started: run.containers.started, down: run.containers.down.map(v => v.name)},
            reboot: (updates !== null) && (updates.reboot === true),
        });
    }
    send_json(res, 200, {batch: {started_at: batch.started_at, ended_at: batch.ended_at, held: batch.held, remotes: rows}});
}

// POST /api/v1/vulnerabilities/seen {"remotes": ["vps1", "vps2"]}
//
// The problems bar closed on the new CVEs of these machines: they are not new from now on, for
// every page, and their problem goes at the next minute's check. Answers the machines marked.
async function handle_vulnerabilities_seen(app, req, res)
{
    const body = await body_fields(req, BODY_LIMIT_BYTES);
    if ((Array.isArray(body.remotes) === false) || body.remotes.some(v => typeof v !== 'string')) {
        send_json(res, 400, {error: 'remotes: the names of the machines whose new CVEs were seen'});
        return;
    }
    const remotes = body.remotes.filter(v => app.remote_by_name[v] !== undefined);
    vulnerabilities_kept.seen(app, remotes, Date.now());
    log_event(app, 'vulnerabilities_seen', {remotes: remotes.join(',')});
    send_json(res, 200, {seen: remotes});
}

// POST /api/v1/security/mend {"remote": "vps1", "mend": "ssh_passwords_off"}
// What a check of the Security page mends with a click, done by the machine's root half: ssh's
// passwords off, or on again where the page's own file turned them off, and automatic updates on.
// One at a time a machine. The answer comes once it is done and the machine has been looked at
// again, so the page shows the check as it now is; meanwhile its status says what is being mended.
async function handle_security_mend(app, req, res)
{
    const body = await body_fields(req, BODY_LIMIT_BYTES);
    if (SECURITY_MENDS.includes(body.mend) === false) {
        send_json(res, 400, {error: `mend is one of ${SECURITY_MENDS.join(', ')}`});
        return;
    }
    const remote = (typeof body.remote === 'string') ? app.remote_by_name[body.remote] : undefined;
    if (remote === undefined) {
        send_json(res, 404, {error: `no remote named ${JSON.stringify(body.remote)}`});
        return;
    }
    if (remote.state.phase !== 'online') {
        send_json(res, 409, {error: `${remote.name} is not connected`});
        return;
    }
    if (remote_can(remote, 'security_mend') === false) {
        send_json(res, 400, {error: `the agent on ${remote.name} is from before the Security page's mends; it is asked to update, and can once it has`});
        return;
    }
    if (app.security.mending.has(remote.name)) {
        send_json(res, 409, {error: `${remote.name} is being mended already: ${app.security.mending.get(remote.name)}`});
        return;
    }
    app.security.mending.set(remote.name, body.mend);
    try {
        await remote_call(app, remote, 'security_mend', {mend: body.mend}, SECURITY_MEND_TIMEOUT_MS);
        log_event(app, 'security_mended', {remote: remote.name, mend: body.mend});
    }
    catch (error) {
        log_event(app, 'security_mend_error', {remote: remote.name, mend: body.mend, reason: error.message});
        app.security.mending.delete(remote.name);
        send_json(res, 502, {error: error.message});
        return;
    }
    await security_check.one(app, remote);
    app.security.mending.delete(remote.name);
    send_json(res, 200, {remote: remote.name, mend: body.mend});
}

// POST /api/v1/apt-upgrade {"remotes": ["vps1", "vps2"]}
// Installs what is waiting on each machine named, at once, from the Remotes list. A machine
// that cannot be upgraded now is left out and said why; the rest start.
async function handle_apt_all(app, req, res)
{
    const body = await body_fields(req, BODY_LIMIT_BYTES);
    if ((Array.isArray(body.remotes) === false) || (body.remotes.length === 0) || body.remotes.some(v => typeof v !== 'string')) {
        send_json(res, 400, {error: 'remotes is a list of the machines to upgrade, by name'});
        return;
    }
    if ((app.apt_all !== null) && (app.apt_all.ended_at === null)) {
        send_json(res, 409, {error: 'machines are being upgraded already: cancel them, or wait for them to end'});
        return;
    }
    const remotes = [];
    const skipped = [];
    for (const name of new Set(body.remotes)) {
        const remote = app.remote_by_name[name];
        const reason = apt_refusal(remote, name);
        if (reason === null) {
            remotes.push(remote);
        }
        else {
            skipped.push({name, reason});
        }
    }
    if (remotes.length === 0) {
        send_json(res, 409, {error: 'none of these machines can be upgraded now', skipped});
        return;
    }
    const held = await own_remote(app, remotes);
    apt_all_run(app, remotes, held).catch(function (error) {
        log_event(app, 'apt_all_error', {reason: error.message});
    });
    send_json(res, 202, {started: remotes.map(v => v.name), held: (held === null) ? null : held.name, skipped});
}

// POST /api/v1/apt-cancel
// Stops every run of the last upgrade of several machines that is still going; one that waits
// for its turn does not start
async function handle_apt_all_cancel(app, res)
{
    const batch = app.apt_all;
    const stopped = [];
    if (batch !== null) {
        for (const name of batch.remotes) {
            const remote = app.remote_by_name[name];
            if (remote === undefined) {
                continue;
            }
            try {
                if ((await apt_cancel(app, remote)).stopped) {
                    stopped.push(name);
                }
            }
            catch (error) {
                log_event(app, 'apt_cancel_error', {remote: name, reason: error.message});
            }
        }
    }
    send_json(res, 200, {stopped});
}

// Why a machine cannot be upgraded now, or null when it can
function apt_refusal(remote, name)
{
    if (remote === undefined) {
        return `no remote named ${JSON.stringify(name)}`;
    }
    if (remote.state.phase !== 'online') {
        return `${name} is not connected`;
    }
    if (remote_can(remote, 'apt') === false) {
        return `the agent on ${name} is from before installing updates — its page says how it updates`;
    }
    if ((remote.state.apt.phase === 'running') || (remote.state.apt.phase === 'waiting')) {
        return `an upgrade is already running on ${name}`;
    }
    return null;
}

// The machine whose Docker runs this serviceman, among these; null when serviceman runs in no
// container, or on none of them
async function own_remote(app, remotes)
{
    if (app.own_container === null) {
        return null;
    }
    const lists = await Promise.all(remotes.map(v => remote_containers_running(app, v).catch(() => null)));
    const index = lists.findIndex(v => (v !== null) && v.some(vv => vv.id === app.own_container));
    return (index === -1) ? null : remotes[index];
}

// A run that goes is stopped on its machine; one that waits for its turn is not started, and
// neither is one that has begun here and not yet asked its machine, which has nothing to stop
async function apt_cancel(app, remote)
{
    const run = remote.state.apt;
    if (run.phase === 'waiting') {
        Object.assign(run, {phase: 'cancelled', ended_at: Date.now()});
        return {stopped: true};
    }
    if (run.phase !== 'running') {
        return {stopped: false, reason: 'nothing is being installed on this machine'};
    }
    if (apt_run.cancel_early(run)) {
        return {stopped: true};
    }
    return remote_call(app, remote, 'apt_cancel', {});
}

// GET /api/v1/remotes/<name>/metrics?range=10m|1h|24h|7d|30d
// The machine's charts: its numbers over the range, as its agent keeps them on its own disk.
// The last answer for each range is kept here too, and shown while the machine is away, with
// `away: true`: the minutes before it went are what the reader came for.
async function handle_remote_metrics(app, res, name, range)
{
    const remote = app.remote_by_name[name];
    if (remote === undefined) {
        send_json(res, 404, {error: `no remote named ${JSON.stringify(name)}`});
        return;
    }
    if (METRICS_RANGES.includes(range) === false) {
        send_json(res, 400, {error: `the range is one of ${METRICS_RANGES.join(', ')}`});
        return;
    }
    const kept = remote.state.metrics[range];
    if (remote.state.phase !== 'online') {
        if (kept === undefined) {
            send_json(res, 409, {error: `${name} is not connected, and its charts are kept on it`});
            return;
        }
        send_json(res, 200, Object.assign({}, kept, {away: true}));
        return;
    }
    if (remote_can(remote, 'metrics') === false) {
        send_json(res, 400, {error: `the agent on ${name} is from before charts: an update to 1.9 or newer brings them`, old_agent: true});
        return;
    }
    if ((range === '10m') && (remote_can(remote, 'metrics_live') === false)) {
        send_json(res, 400, {error: `the agent on ${name} is from before the ten-minute chart: an update to 1.32 or newer brings it`});
        return;
    }
    try {
        // The ten minutes are read every 1, 2 or 5 seconds, as picked at the machine's head, the
        // machine asked only for the seconds after the last point kept
        const answer = await remote_metrics_read(app, remote, range);
        send_json(res, 200, Object.assign({}, answer, {away: false}));
    }
    catch (error) {
        send_json(res, 502, {error: error.message});
    }
}

// GET /api/v1/remotes/<name>/uptime?days=30
// The machine's uptime by day, counted by its agent from servermon's lines: for each day, how
// long was known and how long of it the machine was down, with the stretches. The last answer is
// kept here and shown while the machine is away, with `away: true`, as the charts are.
// The machine restarted, as from its root half: refused while it is away, where its agent or
// root half cannot, and while another machine's restart is not over, for two machines that
// serve the same thing are never to be down at once. The answer comes once its agent says the
// machine is going down; machine_restart follows it from there, in the status.
async function handle_remote_restart(app, res, name)
{
    const refused = restart_refusal(app, app.remote_by_name[name], name);
    if (refused !== null) {
        send_json(res, refused.status, {error: refused.error});
        return;
    }
    try {
        send_json(res, 200, {remote: name, restart: await machine_restart(app, app.remote_by_name[name])});
    }
    catch (error) {
        send_json(res, 502, {error: error.message});
    }
}

// POST /api/v1/remotes/<name>/devices/open {"device": "/dev/kvm"}, or "gpu", its video card
// A device its machine has and keeps closed, opened to the user its agent runs as, and so to the apps
// it is given to: by a rule of udev's the machine's root half writes (agent_device_open). The owner's
// alone. Answered once the agent opened it: the status says so from then on.
async function remote_device_open_answer(app, req, res, name)
{
    const {device} = await body_fields(req, BODY_LIMIT_BYTES);
    if (program_devices.DEVICES.includes(device) === false) {
        send_json(res, 400, {error: `device is ${program_devices.DEVICES.join(' or ')}: an app is given no other`});
        return;
    }
    const remote = app.remote_by_name[name];
    if (remote === undefined) {
        send_json(res, 404, {error: `no remote named ${JSON.stringify(name)}`});
        return;
    }
    if (remote.state.phase !== 'online') {
        send_json(res, 409, {error: `${name} is not connected`});
        return;
    }
    if ((remote_can(remote, 'device_open') === false) || ((device === 'gpu') && (remote.state.resources.gpu_nodes === undefined))) {
        send_json(res, 400, {error: `the agent on ${name} is from before opening a device; it is asked to update, and can once it has`});
        return;
    }
    try {
        const said = await remote_call(app, remote, 'device_open', {device}, DEVICE_OPEN_TIMEOUT_MS);
        const odd = remote_said_refusal('devices', said.devices) || remote_said_refusal('gpu_nodes', said.gpu_nodes) || remote_said_refusal('nvidia_lacks', said.nvidia_lacks);
        if (odd !== null) {
            throw new Error(`${name} answered in a shape that cannot be kept: ${odd}`);
        }
        remote_devices_keep(app, remote, said);
    }
    catch (error) {
        log_event(app, 'device_open_error', {remote: name, device, reason: error.message});
        send_json(res, 502, {error: error.message});
        return;
    }
    log_event(app, 'device_opened', {remote: name, device});
    send_json(res, 200, {remote: name, devices: remote.state.resources.devices});
}

// What a restart of the machine would touch, for the page that asks first, and why it would
// be refused now, or null
async function handle_remote_restart_facts(app, res, name)
{
    const remote = app.remote_by_name[name];
    if (remote === undefined) {
        send_json(res, 404, {error: `no remote named ${JSON.stringify(name)}`});
        return;
    }
    const refused = restart_refusal(app, remote, name);
    if ((refused !== null) && (remote.state.phase !== 'online')) {
        send_json(res, refused.status, {error: refused.error});
        return;
    }
    const facts = await machine_restart_facts(app, remote);
    send_json(res, 200, Object.assign({remote: name, refused: (refused === null) ? null : refused.error}, facts));
}

// Why a machine may not be restarted now, {status, error}, or null
function restart_refusal(app, remote, name)
{
    if (remote === undefined) {
        return {status: 404, error: `no remote named ${JSON.stringify(name)}`};
    }
    if (remote.state.phase !== 'online') {
        return {status: 409, error: `${name} is not connected`};
    }
    if (remote_can(remote, 'machine_restart') === false) {
        return {status: 400, error: `the agent on ${name} is from before restarting machines; it is asked to update, and can once it has`};
    }
    if (remote_can(remote, 'root') === false) {
        return {status: 400, error: `${name} has no root agent, and only it restarts a machine: its page says how to install it, or its Shell restarts it by hand, sudo reboot`};
    }
    const busy = machine_restart.busy(app);
    if (busy === name) {
        return {status: 409, error: `${name} is restarting already`};
    }
    if (busy !== null) {
        return {status: 409, error: `${busy} is restarting: one machine at a time, this one once it is back`};
    }
    return null;
}

async function handle_remote_uptime(app, res, name, days_text)
{
    const remote = app.remote_by_name[name];
    if (remote === undefined) {
        send_json(res, 404, {error: `no remote named ${JSON.stringify(name)}`});
        return;
    }
    const days = (days_text === null) ? 30 : Number(days_text);
    if ((Number.isInteger(days) === false) || (days < 1) || (days > 90)) {
        send_json(res, 400, {error: 'days is a whole number from 1 to 90'});
        return;
    }
    const kept = remote.state.uptime;
    if (remote.state.phase !== 'online') {
        if (kept === null) {
            send_json(res, 409, {error: `${name} is not connected, and its uptime is counted on it`});
            return;
        }
        send_json(res, 200, Object.assign({}, kept, {away: true}));
        return;
    }
    if (remote_can(remote, 'uptime') === false) {
        send_json(res, 400, {error: `the agent on ${name} is from before uptime: an update to 1.22 or newer brings it`, old_agent: true});
        return;
    }
    try {
        const answer = await remote_uptime_read(app, remote, days);
        send_json(res, 200, Object.assign({}, answer, {away: false}));
    }
    catch (error) {
        send_json(res, 502, {error: error.message});
    }
}

// GET /api/v1/remotes/<name>/hardware
// What the machine is made of, as its agent reads it when this is asked: no beat carries it. The last
// answer is kept here and given while the machine is away, with `away: true`.
async function remote_hardware_answer(app, res, name)
{
    const remote = app.remote_by_name[name];
    if (remote === undefined) {
        send_json(res, 404, {error: `no remote named ${JSON.stringify(name)}`});
        return;
    }
    const kept = remote.state.hardware;
    if (remote.state.phase !== 'online') {
        if (kept === null) {
            send_json(res, 409, {error: `${name} is not connected, and its hardware is read on it`});
            return;
        }
        send_json(res, 200, Object.assign({}, kept, {away: true}));
        return;
    }
    if (remote_can(remote, 'hardware') === false) {
        send_json(res, 400, {error: `the agent on ${name} is from before reading the hardware: an update brings it`, old_agent: true});
        return;
    }
    try {
        const answer = await remote_hardware_read(app, remote);
        send_json(res, 200, Object.assign({}, answer, {away: false}));
    }
    catch (error) {
        send_json(res, 502, {error: error.message});
    }
}

// GET /api/v1/remotes/<name>/terminals
// POST /api/v1/remotes/<name>/terminals (body: {name, cols, rows, env, cwd})
// POST /api/v1/remotes/<name>/terminals/<term>/signal (body: {signal, to})
// POST /api/v1/remotes/<name>/terminals/<term>/end
// One machine's kept terminals, through the Terminal module: the doors are the module's, the
// machine is asked over the link its agent dialled. A new one is the name asked for, or the
// lowest number no terminal has; its shell gets the variables of `env` and starts in `cwd`,
// and the answer is {name, created}, created false when it was running already. The list is
// read when asked and kept nowhere: the agent reads its terminals' notes as its own user.
async function handle_terminals(app, req, res, name, tail)
{
    const remote = app.remote_by_name[name];
    if (remote === undefined) {
        send_json(res, 404, {error: `no remote named ${JSON.stringify(name)}`});
        return;
    }
    if (remote.state.phase !== 'online') {
        send_json(res, 409, {error: `${name} is not connected`});
        return;
    }
    await terminal_serve(req, res, {
        call: (method, params) => terminal_call(app, remote, req.control_token, method, params),
        join: v => terminal_join(app, req, remote, v),
        tail,
    });
}

// What the Terminal module asks of the machine, with this host's refusals: an agent from before
// what is asked, a name or an env it would not take. A token whose terminals are fenced has those
// of its own fence alone, and the machine keeps it to them (token_fence).
async function terminal_call(app, remote, token, method, params)
{
    if (method === 'term_list') {
        if (remote_can(remote, 'term_list') === false) {
            throw status_error(400, `the agent on ${remote.name} is from before kept terminals — its page says how it updates`);
        }
        const listed = await remote_call(app, remote, method, {}, MACHINE_READ_TIMEOUT_MS);
        return params.all ? listed : Object.assign({}, listed, {items: await terminals_seen(app, token, listed.items)});
    }
    const fence = token_fence(token);
    const before = (fence === null) ? null : fence_before(remote, fence);
    if (before !== null) {
        throw status_error(400, `the agent on ${remote.name} is from before ${before} — its page says how it updates`);
    }
    if ((remote_can(remote, 'term_list') === false) || ((method !== 'term_end') && (remote_can(remote, 'term_signal') === false))) {
        throw status_error(400, `the agent on ${remote.name} is from before ${(method === 'term_end') ? 'kept terminals' : 'creating and signalling terminals'} — its page says how it updates`);
    }
    const refused = (method === 'term_create') ? term_create_refusal(params.env, params.cwd) : null;
    if (refused !== null) {
        throw status_error(400, refused);
    }
    // An empty env or folder is none: the shell's own
    const asked = (method === 'term_create') ? Object.assign({}, params, {env: params.env || undefined, cwd: params.cwd || undefined}) : params;
    // An older agent would start the shell without them, and answer as if it had not
    if (((asked.env !== undefined) || (asked.cwd !== undefined)) && (remote_can(remote, 'term_env') === false)) {
        throw status_error(400, `the agent on ${remote.name} is from before env and cwd for a new terminal — its page says how it updates`);
    }
    if (term_name_valid(asked.name) === false) {
        throw status_error(400, `a terminal name is letters, digits, - and _, at most 64 of them: ${JSON.stringify(asked.name)}`);
    }
    let answer;
    try {
        answer = await remote_call(app, remote, method, (fence === null) ? asked : Object.assign({}, asked, {fence}), MACHINE_READ_TIMEOUT_MS);
    }
    catch (error) {
        throw status_error(400, error.message);
    }
    log_event(app, 'terminal_call', {remote: remote.name, method, term: asked.name});
    return answer;
}

// Joining a terminal is a stream that goes both ways: made here, and joined once, within a
// minute, by a WebSocket at its address (handle_control_upgrade), by whoever asked for it
function terminal_join(app, req, remote, name)
{
    if ((remote_can(remote, 'term_list') === false) || (remote_can(remote, 'term_signal') === false)) {
        throw status_error(400, `the agent on ${remote.name} is from before kept terminals — its page says how it updates`);
    }
    if (term_name_valid(name) === false) {
        throw status_error(400, `a terminal name is letters, digits, - and _, at most 64 of them: ${JSON.stringify(name)}`);
    }
    const token = req.control_token;
    const stream = stream_open(app, {
        title: `the terminal ${name} on ${remote.name}`,
        base: `/api/v1/remotes/${encodeURIComponent(remote.name)}/terminals`,
        command: 'join',
        item: name,
        token: (token === undefined) ? null : token.id,
        join: {remote: remote.name, term: name},
    });
    return {stream: stream.id, url: stream.url};
}

function status_error(status, message)
{
    const out = new Error(message);
    out.status = status;
    return out;
}

// POST /api/v1/remotes/<name>/screenshot
// What is on that machine's screen, right now and only when asked. The picture is answered as
// a png and kept nowhere: this door reads a screen, it does not watch one.
async function handle_screenshot(app, res, name)
{
    const remote = app.remote_by_name[name];
    if (remote === undefined) {
        send_json(res, 404, {error: `no remote named ${JSON.stringify(name)}`});
        return;
    }
    if (remote.state.phase !== 'online') {
        send_json(res, 409, {error: `${name} is not connected`});
        return;
    }
    if (remote_can(remote, 'screenshot') === false) {
        send_json(res, 400, {error: `the agent on ${name} is from before screenshots — its page says how it updates`});
        return;
    }
    try {
        const answer = await remote_call(app, remote, 'screenshot', {}, SCREENSHOT_TIMEOUT_MS);
        if (answer.ok === false) {
            // Every way that was tried and what it said: on wayland this is the answer to
            // "what does this machine allow", not a footnote to a failure
            send_json(res, 502, {error: `no way to take a picture of the screen on ${name}`, tried: answer.tried});
            return;
        }
        const png = Buffer.from(answer.png, 'base64');
        log_event(app, 'screenshot_taken', {remote: remote.name, method: answer.method, bytes: png.length});
        res.writeHead(200, {'content-type': 'image/png', 'content-length': png.length, 'cache-control': 'no-store'});
        res.end(png);
    }
    catch (error) {
        send_json(res, 502, {error: error.message});
    }
}


// POST /api/v1/services/<name>/start
// POST /api/v1/services/<name>/stop
// POST /api/v1/services/<name>/restart
// POST /api/v1/services/<name>/update
// POST /api/v1/services/<name>/replace   an app folder takes the new version sent to <folder>.new
function handle_action(app, req, res, name, action)
{
    if (req.method !== 'POST') {
        send_json(res, 405, {error: `${action} is a POST`});
        return;
    }
    const service = app.service_by_name[name];
    if (service === undefined) {
        send_json(res, 404, {error: `no service named ${name}`});
        return;
    }
    if (service.type === 'external') {
        send_json(res, 400, {error: `${name} runs somewhere else; serviceman gives it an address, nothing more`});
        return;
    }
    if (service.type === 'files') {
        send_json(res, 400, {error: `${name} is a folder of files serviceman serves itself; nothing runs to start or stop`});
        return;
    }
    if ((action === 'update') && ((service.type !== 'shell') || (service.lifecycle.install === null))) {
        send_json(res, 400, {error: `${name} has no install line: there is nothing to fetch again`});
        return;
    }
    if ((action === 'pull') && (service.type !== 'docker')) {
        send_json(res, 400, {error: `${name} is not made from an image — there is nothing to pull`});
        return;
    }
    const move = service_moves(app).going[name];
    if ((move !== undefined) && (action !== 'start')) {
        send_json(res, 409, {error: `${name} is on its way to ${move.to}: stop the move first`});
        return;
    }
    if (action === 'start') {
        // Asking is a change: whatever serviceman gave up on, it tries again now
        service_try_again(app, service);
    }
    // The page that sent the new version waits for it to be in, and is told what failed, or
    // whether a data/ the new files brought was set aside for the app's own
    if (action === 'replace') {
        service_replace(app, service).then(function (done) {
            send_json(res, 200, Object.assign(view_from_service(service), {data_dropped: done.data_dropped}));
        }, function (error) {
            log_event(app, 'control_error', {service: service.name, reason: error.message});
            send_json(res, (error.status === undefined) ? 502 : error.status, new_version_error(error));
        });
        return;
    }
    const promise = action_promise(app, service, action);
    promise.catch(function (error) {
        log_event(app, 'control_error', {service: service.name, reason: error.message});
    });
    send_json(res, 202, view_from_service(service));
}

// PUT /api/v1/apps/<name>   an app of files, the zip of its folder as the body
// A name serviceman has not seen yet becomes a folder of files at an address of its own; a known
// one gets the new version. `curl -T notes.zip`, through the control socket too, with a token
// that may send apps; one kept to the apps it makes is refused another's before its zip is read.
// The answer says where it answers.
async function handle_app_put(app, req, res, name)
{
    if (req.method !== 'PUT') {
        send_json(res, 405, {error: 'an app is a PUT with the zip of its folder as the body: curl -T notes.zip'});
        return;
    }
    if (app_token_refused(app, req, res, name)) {
        return;
    }
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'serviceman-zip-'));
    const zip = path.join(dir, 'app.zip');
    try {
        let written;
        try {
            written = await body_file_write(req, zip, ZIP_LIMIT_BYTES);
        }
        catch (error) {
            send_json(res, (error.status === undefined) ? 400 : error.status, {error: `the zip was not read whole: ${error.message}`});
            return;
        }
        if (written.bytes === 0) {
            send_json(res, 400, {error: 'the body is empty: the zip goes as the body, curl -T notes.zip'});
            return;
        }
        const hang_up = new AbortController();
        res.on('close', function () {
            if (res.writableFinished === false) {
                hang_up.abort();
            }
        });
        try {
            const done = await app_files_put(app, name, zip, req.control_token, hang_up.signal);
            // Where it answers here, on serviceman's own door, and the name it has outside, which a
            // machine's door answers on its own port
            send_json(res, done.made ? 201 : 200, {name, made: done.made, address: done.address, public: done.public, files: done.files, bytes: done.bytes, service: view_from_service(done.service)});
        }
        catch (error) {
            log_event(app, 'control_error', {service: name, reason: error.message});
            send_json(res, (error.status === undefined) ? 502 : error.status, {error: error.message});
        }
    }
    finally {
        fs.rmSync(dir, {recursive: true, force: true});
    }
}

// PUT /api/v1/apps/<name>/socket   {socket, remote}: an app its program reaches through a
// socket file, on that machine or on this host (app_socket_put). The answer says where it
// answers, as for an app of files.
async function handle_app_socket(app, req, res, name)
{
    if (req.method !== 'PUT') {
        send_json(res, 405, {error: 'an app on a socket is a PUT of {"socket": "~/app.sock", "remote": "laptop"}'});
        return;
    }
    if (app_token_refused(app, req, res, name)) {
        return;
    }
    try {
        const done = await app_socket_put(app, name, await body_fields(req, BODY_LIMIT_BYTES), req.control_token);
        send_json(res, done.made ? 201 : 200, {name, made: done.made, address: done.address, public: done.public, service: view_from_service(done.service)});
    }
    catch (error) {
        log_event(app, 'control_error', {service: name, reason: error.message});
        send_json(res, (error.status === undefined) ? 502 : error.status, {error: error.message});
    }
}

// PUT /api/v1/apps/<name>/php?remote=<machine>&file=<adminer.php>   the file as the body: an
// app folder of its own on that machine, run in serviceman's PHP image (app_php_put). The owner's
// alone; the answer says where it answers, as for an app of files.
async function handle_app_php(app, req, res, url, name)
{
    if (req.method !== 'PUT') {
        send_json(res, 405, {error: 'a PHP app is a PUT of its .php file, ?remote=<machine>&file=<its name>'});
        return;
    }
    try {
        const bytes = await body_bytes_read(req, PHP_LIMIT_BYTES);
        const done = await app_php_put(app, name, String(url.searchParams.get('file') || ''), bytes, String(url.searchParams.get('remote') || ''));
        send_json(res, 201, {name, made: true, address: done.address, public: done.public, service: view_from_service(done.service)});
    }
    catch (error) {
        log_event(app, 'control_error', {service: name, reason: error.message});
        send_json(res, (error.status === undefined) ? 502 : error.status, {error: error.message});
    }
}

// PUT /api/v1/apps/<name>/file-browser (body)   {remote, path}: serviceman's File Manager put on
// that machine as an app folder over the folder, path null for one kept for it
// (app_file_browser_put). The owner's alone; the answer says where it answers.
async function handle_app_file_browser(app, req, res, name)
{
    if (req.method !== 'PUT') {
        send_json(res, 405, {error: 'a file browser is a PUT of {"remote": "laptop", "path": "/srv/photos"}, path null for a folder kept for it'});
        return;
    }
    try {
        const done = await app_file_browser_put(app, name, await body_fields(req, BODY_LIMIT_BYTES));
        send_json(res, 201, {name, made: true, address: done.address, public: done.public, service: view_from_service(done.service)});
    }
    catch (error) {
        log_event(app, 'control_error', {service: name, reason: error.message});
        send_json(res, (error.status === undefined) ? 502 : error.status, {error: error.message});
    }
}

// PUT /api/v1/apps/<name>/github (body)   {address, token}: a repository on GitHub, or one folder
// of it, as an app of files (app_github_put), with a token for a private one; sent again with the
// app's own address, what is there now, which an app folder that names a repository takes too. The
// owner's alone; the answer says where it answers, as for an app of files.
async function handle_app_github(app, req, res, name)
{
    if (req.method !== 'PUT') {
        send_json(res, 405, {error: 'an app from GitHub is a PUT of {"address": "https://github.com/you/games"}'});
        return;
    }
    const hang_up = new AbortController();
    res.on('close', function () {
        if (res.writableFinished === false) {
            hang_up.abort();
        }
    });
    try {
        const given = await body_fields(req, BODY_LIMIT_BYTES);
        const done = await app_github_put(app, name, given.address, ZIP_LIMIT_BYTES, hang_up.signal, given.token);
        send_json(res, done.made ? 201 : 200, {name, made: done.made, commit: done.commit, taken: done.taken, data_dropped: done.data_dropped, data_files: done.data_files, address: done.address, public: done.public, files: done.files, bytes: done.bytes, service: view_from_service(done.service)});
    }
    catch (error) {
        log_event(app, 'control_error', {service: name, reason: error.message});
        send_json(res, (error.status === undefined) ? 502 : error.status, new_version_error(error));
    }
}

// A service's repository on GitHub: how it stands with it, another one, none
async function service_github_answer(app, req, res, name)
{
    const service = app.service_by_name[name];
    if (service === undefined) {
        send_json(res, 404, {error: `no service named ${name}`});
        return;
    }
    if (req.method === 'GET') {
        await service_github_send(app, res, service);
        return;
    }
    if (req.method === 'PUT') {
        await service_github_put(app, req, res, service);
        return;
    }
    if (req.method === 'DELETE') {
        await service_github_delete(app, res, service);
        return;
    }
    send_json(res, 405, {error: 'the repository of a service is asked about with a GET, named with a PUT of {"address": "https://github.com/you/games"}, and taken away with a DELETE'});
}

// GET /api/v1/services/<name>/github
// The last commit there and the one that runs here (service_github_news). A GitHub that does not
// say is no failure of this call: why it does not is in the answer, beside what is known here.
async function service_github_send(app, res, service)
{
    if ((service.github === undefined) || (service.github === null)) {
        send_json(res, 404, {error: `${service.name} has no repository on GitHub`});
        return;
    }
    send_json(res, 200, await service_github_news(app, service, signal_of(res)));
}

// PUT /api/v1/services/<name>/github (body)
// {address, token}: the repository its new versions are taken from, and a token for a private one,
// left out for the one that is kept. GitHub is asked for its last commit with the two of them
// first, and what it refuses changes nothing here. No version comes in by it.
async function service_github_put(app, req, res, service)
{
    let token;

    const body = await body_fields(req, BODY_LIMIT_BYTES);
    const given = github_address_parse(body.address);
    if (given === null) {
        send_json(res, 400, {error: 'the address of a repository on GitHub is required: https://github.com/you/games, or of a folder in it'});
        return;
    }
    if ((service_version_folder(service) === null) && ((service.type !== 'files') || (service.folder !== null))) {
        send_json(res, 400, {error: `${service.name} is taken from no repository: an app folder is, a docker service kept as a folder, or an app of files that serviceman keeps`});
        return;
    }
    try {
        token = github_token_from_text(body.token);
        await github_commit_last(given, (token === null) ? github_token_read(app, given) : token, signal_of(res));
    }
    catch (error) {
        send_json(res, (error.status === undefined) ? 502 : error.status, {error: error.message});
        return;
    }
    await config_file_mutate(app, res, v => service_github_name(v, service.name, given.address), 404, async function () {
        if (token !== null) {
            github_token_write(app, given, token);
        }
        log_event(app, 'service_github_put', {service: service.name, address: given.address});
    });
}

// DELETE /api/v1/services/<name>/github
// The service goes on as it is; the token stays in Secrets, as every secret does
async function service_github_delete(app, res, service)
{
    await config_file_mutate(app, res, v => service_github_name(v, service.name, undefined), 404, async function () {
        log_event(app, 'service_github_delete', {service: service.name});
    });
}

// The repository a service of the config names, `undefined` for none; why it cannot be named, or
// null, as config_file_mutate asks of a change
function service_github_name(json, name, address)
{
    const entry = json.services.find(v => v.name === name);
    if (entry === undefined) {
        return `no service named ${name}`;
    }
    entry.github = address;
    return null;
}

// Aborted once whoever asked is gone
function signal_of(res)
{
    const hang_up = new AbortController();
    res.on('close', () => hang_up.abort());
    return hang_up.signal;
}

// PUT /api/v1/apps/<name>/folder?remote=<machine>&image=<image>&devices=</dev/kvm,gpu>&title=<title>&start=<on_demand|always>&beside=<app> (body, header:x-app-env)
// A small web app on a machine, or its next version: the zip of its folder as the body
// (app_folder_put), and the variables it is given in a header, base64 of their JSON (app_env_read):
// an address is in every log on its way. For the owner, and for a token with the app_folders right.
// What is wrong with the call itself is said before the zip is read. Answered once the app answers;
// what fails says the step it failed at and the last lines of what ran there.
async function app_folder_put_answer(app, req, res, url, name)
{
    if (req.method !== 'PUT') {
        send_json(res, 405, {error: 'an app on a machine is a PUT with the zip of its folder as the body, ?remote=<machine>&image=<image>: curl -T notes.zip'});
        return;
    }
    if (app_token_refused(app, req, res, name)) {
        return;
    }
    const given = {};
    for (const key of ['remote', 'image', 'title', 'start', 'beside']) {
        given[key] = String(url.searchParams.get(key) || '').trim();
    }
    given.devices = Array.from(new Set(url.searchParams.getAll('devices').flatMap(v => v.split(',')).map(v => v.trim()).filter(v => (v !== ''))));
    const hang_up = new AbortController();
    res.on('close', function () {
        if (res.writableFinished === false) {
            hang_up.abort();
        }
    });
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'serviceman-zip-'));
    const zip = path.join(dir, 'app.zip');
    try {
        given.env = app_env_read.header(req.headers['x-app-env']);
        await app_folder_put.check(app, name, given, req.control_token);
        if (hang_up.signal.aborted) {
            return;
        }
        let written;
        try {
            written = await body_file_write(req, zip, ZIP_LIMIT_BYTES);
        }
        catch (error) {
            send_json(res, (error.status === undefined) ? 400 : error.status, {error: `the zip was not read whole: ${error.message}`, step: 'check', said: []});
            return;
        }
        if (written.bytes === 0) {
            send_json(res, 400, {error: 'the body is empty: the zip goes as the body, curl -T notes.zip', step: 'check', said: []});
            return;
        }
        const done = await app_folder_put(app, name, given, zip, req.control_token, hang_up.signal);
        send_json(res, done.made ? 201 : 200, {name, made: done.made, remote: done.remote, image: done.image, devices: done.service.devices, address: done.address, tailnet: done.tailnet, public: done.public, boards: done.boards, env: done.env, files: done.files, bytes: done.bytes, data_files: done.data_files, service: view_from_service(done.service)});
    }
    catch (error) {
        log_event(app, 'control_error', {service: name, step: error.step, reason: error.message});
        const {step, said, kept} = error;
        send_json(res, (error.status === undefined) ? 502 : error.status, Object.assign({error: error.message, step, said}, (kept === undefined) ? {} : {kept}));
    }
    finally {
        fs.rmSync(dir, {recursive: true, force: true});
    }
}

// PUT /api/v1/apps/<name>/env (body)   {"APP_URL": "https://…", "OLD": null}
// The variables of an app run in an image on a machine, with no new version of it: null takes one
// away, the rest stay (app_env_put). For the owner, of any program, and for a token as the folder's
// call is. Answered with their names once an app that ran runs with them.
async function app_env_put_answer(app, req, res, name)
{
    if (req.method !== 'PUT') {
        send_json(res, 405, {error: 'the variables of an app are a PUT of {"APP_URL": "https://example.com"}, null to take one away'});
        return;
    }
    try {
        const bytes = await body_bytes_read(req, app_env_check.BYTES_MAX);

        // Asked once the body is in, with nothing awaited before the name is held: what another made
        // under it meanwhile is theirs
        if (app_folder_refused(app, req, res, name, 'set the variables of')) {
            return;
        }
        send_json(res, 200, {env: await app_env_put(app, name, app_env_read(bytes))});
    }
    catch (error) {
        log_event(app, 'control_error', {service: name, step: error.step, reason: error.message});
        const {step = 'check', said = [], kept} = error;
        send_json(res, (error.status === undefined) ? 502 : error.status, Object.assign({error: error.message, step, said}, (kept === undefined) ? {} : {kept}));
    }
}

// DELETE /api/v1/apps/<name>   an app folder taken out of serviceman and stopped, as DELETE of its
// service does; its folder, data/ in it, stays on its machine
async function app_folder_delete_answer(app, req, res, name)
{
    if (app_folder_refused(app, req, res, name, 'remove')) {
        return;
    }
    const service = app.service_by_name[name];
    if ((service !== undefined) && (app_kind_sent(service) !== 'folder')) {
        send_json(res, 409, {error: `${name} is no app folder run in an image: it is removed on its page`});
        return;
    }
    if (app.files_sending.has(name)) {
        send_json(res, 409, {error: `${name} is taking a zip now: remove it when that is over`});
        return;
    }
    await service_delete(app, req, res, name);
}

// A token with the app_folders right starts, stops and removes the app folders run in an image on
// the machines it sees, or of those the ones it made. Any other token has no way here, and the
// owner is asked nothing.
//
//     true when the refusal is sent
function app_folder_refused(app, req, res, name, act)
{
    const token = req.control_token;
    if (token === undefined) {
        return false;
    }
    const service = app.service_by_name[name];
    if (service === undefined) {
        send_json(res, 404, {error: `no app named ${name}`});
        return true;
    }
    if (app_token_refused(app, req, res, name, act)) {
        return true;
    }
    const seen = token_sees_service(token, service);
    if (seen && (app_kind_sent(service) === 'folder')) {
        return false;
    }
    send_json(res, 403, {error: `the token ${JSON.stringify(token.label)} may not ${act} ${name}: ${seen ? 'it is no app folder run in an image' : 'it runs on a machine the token does not see'}`});
    return true;
}

// A token kept to the apps it makes, asking for an app it did not make, is refused here, as a
// right it lacks is (token_allowed): before its body is read, with a 403 that says why. The put
// asks again as it takes the name, for what another made while this one was on its way.
//
//     act   what it asks to do with it, for the words of the refusal (app_token_refusal)
//
//     true when the 403 is sent
function app_token_refused(app, req, res, name, act)
{
    const refused = app_token_refusal(app, req.control_token, name, act);
    if (refused === null) {
        return false;
    }
    const token = req.control_token;
    log_event(app, 'control_token_refused', {client: req.socket.remoteAddress, token: token.label, method: req.method, path: url_logged(req.url), reason: refused});
    send_json(res, 403, {error: `the token ${JSON.stringify(token.label)} ${refused}`});
    return true;
}

// GET /api/v1/apps   the apps a sender may send to, {apps_own, apps}: for a token kept to the
// apps it makes (apps_own true), those it made; for any other, and for the owner, every app of
// files, every app on a socket and every app folder run in an image, the kinds the PUTs under
// /api/v1/apps make. One that runs on a machine itself takes a new version another way, with the
// versions right (/api/v1/services/<name>/zip), and is not here.
// A token sees the kinds its rights send, one with apps_read all of them, and the app folders of the
// machines it sees.
//
//     apps  [{name, kind, address, public, boards}], in the config's order; an app folder has remote,
//           the machine it runs on, phase, how it stands, and tailnet beside them, and for a caller
//           who may change it image, and env, the names of its variables
//     kind  files, socket or folder; address and public as the PUT answers them (app_address_of),
//           boards too, the names of the boards it is on (app_boards_of)
function apps_list_send(app, res, token)
{
    const own = (token !== undefined) && (token.apps_own === true);
    const made = ((token !== undefined) && Array.isArray(token.apps)) ? token.apps : [];
    const apps = [];
    for (const service of app.services) {
        const kind = app_kind_sent(service);
        if ((kind === null) || (own && (made.includes(service.name) === false)) || (app_kind_seen(service, kind, token) === false)) {
            continue;
        }
        const runs = (kind === 'folder') ? {remote: service.remotes[0], phase: service_phase(service), tailnet: app_tailnet_of(app, service)} : {};
        const made_of = ((kind === 'folder') && is_app_sender(kind, token)) ? {image: service.image, env: service_env_names(app, service)} : {};
        apps.push(Object.assign({name: service.name, kind}, app_address_of(app, service), {boards: app_boards_of(app, service)}, runs, made_of));
    }
    send_json(res, 200, {apps_own: own, apps});
}

// Whether a token's list has a service of this kind: one it sends, and with the read alone one of any.
// An app folder is on a machine besides, which the token has to see
function app_kind_seen(service, kind, token)
{
    if ((is_app_sender(kind, token) === false) && (token.rights.includes('apps_read') === false)) {
        return false;
    }
    return (kind !== 'folder') || (token === undefined) || token_sees_service(token, service);
}

// Whether a caller sends apps of this kind: the owner every one, a token an app folder with the
// app_folders right, the other two with the apps right
function is_app_sender(kind, token)
{
    return (token === undefined) || token.rights.includes((kind === 'folder') ? 'app_folders' : 'apps');
}

// The kind of app a PUT under /api/v1/apps sends a service as: files, socket, folder for an app
// folder run in an image on a machine, or null for none
function app_kind_sent(service)
{
    if (service.type === 'files') {
        return 'files';
    }
    if ((service.type === 'shell') && (service.image !== null) && (service_version_folder(service) !== null)) {
        return 'folder';
    }
    if ((service.type === 'external') && (service.upstream !== undefined) && (service.upstream !== null) && (service.upstream.socket !== undefined)) {
        return 'socket';
    }
    return null;
}

// PUT /api/v1/services/<name>/zip   a new version of an app folder, the zip as the body
// What the page does when a zip is picked on a service's page, as one call for a script:
// `curl -T app.zip`. The caller waits for the new version to be in and running, and is told
// what failed, or how many files of a data/ the zip brought were left out.
async function handle_zip(app, req, res, name)
{
    if (req.method !== 'PUT') {
        send_json(res, 405, {error: 'a new version is a PUT with the zip as its body: curl -T app.zip'});
        return;
    }
    const service = app.service_by_name[name];
    if (service === undefined) {
        send_json(res, 404, {error: `no service named ${name}`});
        return;
    }
    // A folder of its own in the temp dir: two zips on their way never share a file, and what
    // a crash leaves there goes with the container
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'serviceman-zip-'));
    const zip = path.join(dir, `${name}.zip`);
    try {
        let written;
        try {
            written = await body_file_write(req, zip, ZIP_LIMIT_BYTES);
        }
        catch (error) {
            send_json(res, (error.status === undefined) ? 400 : error.status, {error: `the zip was not read whole: ${error.message}`});
            return;
        }
        if (written.bytes === 0) {
            send_json(res, 400, {error: 'the body is empty: the zip goes as the body, curl -T app.zip'});
            return;
        }
        // A sender that hangs up while its zip is checked or sent stops it there
        const hang_up = new AbortController();
        res.on('close', function () {
            if (res.writableFinished === false) {
                hang_up.abort();
            }
        });
        try {
            const done = await service_zip_replace(app, service, zip, req.control_token, hang_up.signal);
            send_json(res, 200, Object.assign(view_from_service(service), done));
        }
        catch (error) {
            log_event(app, 'control_error', {service: service.name, reason: error.message});
            send_json(res, (error.status === undefined) ? 502 : error.status, new_version_error(error));
        }
    }
    finally {
        fs.rmSync(dir, {recursive: true, force: true});
    }
}

// A new version that was not taken, as both of its calls answer it. One that was put in place and
// failed has more than the words: which version is there now, the step it failed at and the last
// lines of what that printed (service_replace); one refused before anything was stopped has not.
//
//     {error: '…', kept: 'old', step: 'start', said: ['…']}
function new_version_error(error)
{
    return (error.kept === undefined) ? {error: error.message} : {error: error.message, kept: error.kept, step: error.step, said: error.said};
}

// GET /api/v1/secrets
// What is kept, how long each value is, and who was given it. Never the values: a page that can
// show a secret is a page that can leak one, and there is no reason to look at what you already
// put there. `env` is the variables kept for the programs (service_env_kept), beside the secrets
// they read. A token that reads repositories on GitHub has `github`, the services they are of.
function secrets_list(app, res)
{
    const kept = secrets_read(app);
    const global = [];
    const services_by_token = github_services_group_by_token(app);
    for (const name of Object.keys(kept.global).sort()) {
        // Who was given it: whoever holds the same value. The page is told their names, no value
        const value = kept.global[name];
        const given_to = Object.keys(kept.services).filter(v => Object.values(kept.services[v]).includes(value)).sort();
        global.push(Object.assign({name, length: value.length, given_to}, (services_by_token[name] === undefined) ? {} : {github: services_by_token[name]}));
    }
    const services = [];
    for (const service of Object.keys(kept.services).sort()) {
        for (const name of Object.keys(kept.services[service]).sort()) {
            services.push({service, name, length: kept.services[service][name].length});
        }
    }
    const env = [];
    for (const service of Object.keys(kept.env).sort()) {
        for (const name of Object.keys(kept.env[service]).filter(v => (kept.env[service][v] !== null)).sort()) {
            env.push({service, name, length: kept.env[service][name].length});
        }
    }
    send_json(res, 200, {global, services, env});
}

// The services that have a repository on GitHub, by the name its token has in the library
function github_services_group_by_token(app)
{
    const out = Object.create(null);
    for (const service of app.services.filter(v => (v.github !== undefined) && (v.github !== null))) {
        const name = github_token_name(github_address_parse(service.github));
        out[name] = (out[name] || []).concat([service.name]).sort();
    }
    return out;
}

// PUT /api/v1/logline (body)
// {endpoint, ui, admin_token}: where Logline is, typed on the page. The admin token goes into the
// Secrets library, never the config, and is not sent back; left empty, the one kept stays. An
// empty endpoint takes Logline out of the config, and no machine sends anything anywhere.
async function logline_put(app, req, res)
{
    const body = await body_fields(req, BODY_LIMIT_BYTES);
    const endpoint = String(((body.endpoint === undefined) || (body.endpoint === null)) ? '' : body.endpoint).trim();
    const ui = String(((body.ui === undefined) || (body.ui === null)) ? '' : body.ui).trim();
    const admin_token = String(((body.admin_token === undefined) || (body.admin_token === null)) ? '' : body.admin_token).trim();
    const admin = (app.config.logline === null) ? 'logline' : app.config.logline.admin;
    if (endpoint !== '') {
        // A wrong address is refused before the token is kept, so nothing lands half-way
        try {
            logline_from_json({endpoint, admin, ui: (ui === '') ? undefined : ui}, 'logline');
        }
        catch (error) {
            send_json(res, 400, {error: error.message});
            return;
        }
    }
    if ((endpoint !== '') && (admin_token !== '')) {
        // Kept before the config names it: the machines are told the moment the config lands,
        // and the telling needs it
        const kept = secrets_read(app);
        kept.global[admin] = admin_token;
        secrets_write(app, kept);
        log_event(app, 'secret_written', {secret: admin});
    }
    await config_file_mutate(app, res, function (json) {
        if (endpoint === '') {
            delete json.logline;
            return null;
        }
        json.logline = {endpoint, admin};
        if (ui !== '') {
            json.logline.ui = ui;
        }
        return null;
    });
}

// POST /api/v1/secrets (body)
// One secret written down, or taken away when the value is empty. `service` says whose it is;
// without one it goes to the library. `copy_from` takes the value out of the library without it
// ever going out to a page and back. With `env` true it is one of the variables kept for that
// service, typed over or taken away (app_env_save).
async function secrets_save(app, req, res)
{
    const body = await body_fields(req, BODY_LIMIT_BYTES);
    const service = String(((body.service === undefined) || (body.service === null)) ? '' : body.service).trim();
    const name = String((body.name === undefined) ? '' : body.name).trim();
    if ((RE_SECRET.test(name) === false) || ((service !== '') && (RE_SECRET.test(service) === false))) {
        send_json(res, 400, {error: 'a name of letters, digits, - . and _ is required'});
        return;
    }
    if (body.env === true) {
        await secrets_save_env(app, res, service, name, body.value);
        return;
    }
    const kept = secrets_read(app);
    let value = ((body.value === undefined) || (body.value === null)) ? '' : String(body.value);
    if ((body.copy_from !== undefined) && (body.copy_from !== null) && (body.copy_from !== '')) {
        const from = kept.global[String(body.copy_from)];
        if (from === undefined) {
            send_json(res, 404, {error: `nothing is kept under ${body.copy_from}`});
            return;
        }
        value = from;
    }
    const bag = (service === '') ? kept.global : ((kept.services[service] === undefined) ? Object.create(null) : kept.services[service]);
    if (value === '') {
        delete bag[name];
    }
    else {
        bag[name] = value;
    }
    if (service !== '') {
        kept.services[service] = bag;
        if (Object.keys(bag).length === 0) {
            delete kept.services[service];
        }
    }
    secrets_write(app, kept);

    // The machine's door wakes a service that sleeps by itself, while its secrets there are these
    doors_tell(app);
    log_event(app, (value === '') ? 'secret_removed' : 'secret_written', {service: (service === '') ? null : service, secret: name});
    secrets_list(app, res);
}

async function secrets_save_env(app, res, service, name, value)
{
    const found = app.service_by_name[service];
    if (found === undefined) {
        send_json(res, 404, {error: `no service named ${service}`});
        return;
    }
    try {
        await app_env_save(app, found, name, ((value === undefined) || (value === '')) ? null : value);
    }
    catch (error) {
        send_json(res, (error.status === undefined) ? 400 : error.status, {error: error.message});
        return;
    }
    secrets_list(app, res);
}

// Stop by hand holds the service stopped until it is started by hand (services_held); a start of
// any kind from here lets it go. A pull starts nothing and leaves it as it is.
function action_promise(app, service, action)
{
    if (action === 'stop') {
        service_held_set(app, service, true);
        return service_stop(app, service, 'asked from the control page');
    }
    if (action !== 'pull') {
        service_held_set(app, service, false);
    }
    if (action === 'update') {
        return service_reinstall(app, service);
    }
    if (action === 'pull') {
        return service_image_pull(app, service);
    }
    if (action === 'start') {
        return service_ensure_running(app, service);
    }
    if (action === 'restart') {
        return service_restart(app, service, 'restarted from the control page');
    }
    return Promise.reject(new Error(`no action ${action}`));
}


// The one-command install, with this host's address already in it. The address is the one the
// machine used to fetch it — a name behind tailscale, a public address, whatever answered — so
// the machine dials back exactly where it came from. `url` overrides it, for the odd case where
// this host is reached by one name and answers on another.
// GET /api/v1/install.sh (header:host)
function send_install(app, req, res)
{
    const text = agent_install_sh(where_from(app, req));
    res.writeHead(200, {
        'content-type': 'text/x-shellscript; charset=utf-8',
        'content-length': Buffer.byteLength(text),
        'cache-control': 'no-store',
    });
    res.end(text);
}

// Where the machine reached this host: what it asked for, and the scheme it must have used.
// The Host header goes into a line of the installer, so only a host name, an address or a
// socket path makes it there: anything else is answered 400 and written nowhere.
function where_from(app, req)
{
    const host = String(req.headers.host || '').trim();
    if ((host === '') || (host === 'localhost')) {
        return `http://127.0.0.1:${app.config.control.port}`;
    }
    if (/^([a-z0-9._-]+|\[[0-9a-f:.]+\])(:\d{1,5})?$/i.test(host) === false) {
        const refusal = new Error(`the Host header is not a host name: ${JSON.stringify(host.slice(0, 80))}`);
        refusal.status = 400;
        throw refusal;
    }
    return `${(req.socket.encrypted === true) ? 'https' : 'http'}://${host}`;
}

// GET /api/v1/agent.js
// The agent as one file, for a machine that has node and nothing else:
// curl -fsSL https://serviceman.example.com/api/v1/agent.js -o serviceman-agent.js
// GET /api/v1/serviceman-mcp.js
// serviceman-mcp as one file, for a coding agent's box with node and the control socket:
// curl --unix-socket /sockets/serviceman.sock http://localhost/api/v1/serviceman-mcp.js -o serviceman-mcp.js
function send_script(res, text, name)
{
    res.writeHead(200, {
        'content-type': 'text/javascript; charset=utf-8',
        'content-length': Buffer.byteLength(text),
        'cache-control': 'no-store',
        'content-disposition': `attachment; filename="${name}"`,
    });
    res.end(text);
}

// One line of base64 and a newline, as a file beside the agent
function send_text(res, text)
{
    const body = `${text}\n`;
    res.writeHead(200, {'content-type': 'text/plain; charset=utf-8', 'content-length': Buffer.byteLength(body), 'cache-control': 'no-store'});
    res.end(body);
}

// GET /navplace
// Every service that has an address, as a NavPlace collection: the plain-text list its desktop
// app reads through `collection_url`, and any page can embed. The links are on the service
// door, whichever door this was asked on — and carry no port when it is the one a browser
// leaves out.
function collection_send(app, res)
{
    const port = (app.listen_port === 80) ? '' : String(app.listen_port);
    const text = render_index_collection(app, port);
    res.writeHead(200, {
        'content-type': 'text/plain; charset=utf-8',
        'content-length': Buffer.byteLength(text),
        'cache-control': 'no-store',
    });
    res.end(text);
}

// GET /api/v1/image-ports (query)
// What the image itself says about its ports — for the form to guess the right one. The
// machine asked is the one named, or any online machine carrying the tag, or any online
// machine at all; a fleet with nobody online has no docker to ask, and answers no ports.
async function image_ports(app, res, image, remote_name)
{
    if ((typeof image !== 'string') || (image === '')) {
        send_json(res, 400, {error: 'an image name is required'});
        return;
    }
    const asked = (remote_name === null) ? '' : remote_name;
    if ((asked !== '') && (asked.startsWith('#') === false) && (app.remote_by_name[asked] === undefined)) {
        send_json(res, 404, {error: `no remote named ${asked} is in the config`});
        return;
    }
    const remote = app.remotes.find(v => (v.state.phase === 'online') && remote_answers(v, asked));
    if (remote === undefined) {
        send_json(res, 200, {ports: []});
        return;
    }
    const answer = await docker_shell(app, remote, ['image', 'inspect', '--format', '{{json .Config.ExposedPorts}}', image]);
    const ports = [];
    if (answer.ok) {
        try {
            for (const key of Object.keys(JSON.parse(answer.stdout) || {})) {
                const port = parseInt(key, 10);
                if (Number.isInteger(port) && (ports.includes(port) === false)) {
                    ports.push(port);
                }
            }
        }
        catch {
        }
    }
    send_json(res, 200, {ports});
}

// Whether a machine is one of those the form named: itself, any machine with the tag, or any
function remote_answers(remote, asked)
{
    if (asked === '') {
        return true;
    }
    if (asked.startsWith('#')) {
        return remote_tags(remote).includes(asked.slice(1));
    }
    return remote.name === asked;
}

// GET /api/v1/config
async function config_send(app, res)
{
    if (app.config.path === undefined) {
        send_json(res, 400, {error: 'serviceman runs without a config file'});
        return;
    }
    const text = await fs.promises.readFile(app.config.path, 'utf8');
    send_json(res, 200, {path: app.config.path, text, hash: text_hash(text)});
}

// POST /api/v1/config/check (body)
async function config_check(app, req, res)
{
    const body = await body_fields(req, BODY_LIMIT_BYTES);
    const refused = config_refused(app, String(body.text));
    if (refused !== null) {
        send_json(res, 200, {ok: false, error: refused});
        return;
    }
    send_json(res, 200, {ok: true});
}

// POST /api/v1/config (body)
function config_save(app, req, res)
{
    return config_locked(app, () => config_write(app, req, res));
}

async function config_write(app, req, res)
{
    if (app.config.path === undefined) {
        send_json(res, 400, {error: 'serviceman runs without a config file'});
        return;
    }
    const body = await body_fields(req, BODY_LIMIT_BYTES);
    let text = String(body.text);
    const on_disk = await fs.promises.readFile(app.config.path, 'utf8');
    if (text_hash(on_disk) !== body.hash) {
        send_json(res, 409, {error: 'the config changed on disk since the editor loaded it — load it again'});
        return;
    }
    const refused = config_refused(app, text);
    if (refused !== null) {
        send_json(res, 400, {ok: false, error: refused});
        return;
    }
    const json = JSON.parse(text);
    const moving = service_move_refusal(app, on_disk, json);
    if (moving !== null) {
        send_json(res, 409, {error: moving});
        return;
    }
    let config = config_from_file(app, json);
    // The apps domain set or moved: every app's name under it goes in with this save, and the
    // editor is given the text as it is saved
    const before = app.config.apps.domain;
    const named = app_domain_names(json, config, before);
    const renamed = (named.added.length > 0) || (named.removed.length > 0);
    if (renamed) {
        text = `${JSON.stringify(json, null, 4)}\n`;
        config = config_from_file(app, json);
    }
    await config_file_save(app.config.path, text);
    log_event(app, 'config_saved', {hash: text_hash(text)});
    const applied = await app_apply_config(app, config);
    const notes = applied.notes.slice();
    if (named.added.length > 0) {
        notes.unshift(`${named.added.join(', ')}: named under ${config.apps.domain} too`);
    }
    if (named.removed.length > 0) {
        notes.unshift(`${named.removed.join(', ')}: no longer named under ${before}`);
    }
    send_json(res, 200, Object.assign({ok: true, restart_needed: applied.restart_needed, notes, hash: text_hash(text)}, renamed ? {text} : {}));
}

// PUT /api/v1/apps   {auth}, {tailnet}, {http_said}, or more than one. `auth` is the wall in
// front of the page of apps and of every app with none of its own, a new one too, or null for
// none; an app's own wall stays its own either way. `tailnet` false takes the apps off the
// tailnet, no port of their own there ("ports": null), to be reached by localhost through a
// machine's board; true gives them their ports back. `http_said` false says that the apps'
// tailnet links are http on the Tailscale page alone, not on Services, Addresses, Health or the page
// of apps; true says it everywhere again
async function apps_settings_update(app, req, res)
{
    const body = await body_fields(req, BODY_LIMIT_BYTES);
    const fields = ((body === null) || (typeof body !== 'object')) ? {} : body;
    const auth = fields.auth;
    const tailnet = fields.tailnet;
    const http_said = fields.http_said;
    if ((auth === undefined) && (tailnet === undefined) && (http_said === undefined)) {
        send_json(res, 400, {error: 'the body says auth, tailnet, http_said, or more than one: {"auth": "authwall"}, {"tailnet": false}, {"http_said": false}'});
        return;
    }
    if ((auth !== undefined) && (auth !== null) && ((typeof auth !== 'string') || (auth.trim() === ''))) {
        send_json(res, 400, {error: 'auth: the name of the service every app stands behind, or null for none'});
        return;
    }
    if ((tailnet !== undefined) && (typeof tailnet !== 'boolean')) {
        send_json(res, 400, {error: 'tailnet: true, each app at a port of its own on the tailnet, or false, none, the apps reached by localhost through a machine\'s board'});
        return;
    }
    if ((http_said !== undefined) && (typeof http_said !== 'boolean')) {
        send_json(res, 400, {error: 'http_said: true, the apps\' tailnet links said to be http wherever they are shown, or false, on the Tailscale page alone'});
        return;
    }
    await config_file_mutate(app, res, function (json) {
        const apps = ((json.apps !== null) && (typeof json.apps === 'object') && (Array.isArray(json.apps) === false)) ? json.apps : {};
        if (auth === null) {
            delete apps.auth;
        }
        else if (auth !== undefined) {
            apps.auth = auth.trim();
        }
        // Off is no ports; back on is the first port as it was, or 3400 when none was said
        if (tailnet === false) {
            apps.ports = null;
        }
        else if ((tailnet === true) && (apps.ports === null)) {
            delete apps.ports;
        }
        // Said everywhere is the default, and leaves no key behind
        if (http_said === false) {
            apps.http_said = false;
        }
        else if (http_said === true) {
            delete apps.http_said;
        }
        if (Object.keys(apps).length === 0) {
            delete json.apps;
        }
        else {
            json.apps = apps;
        }
        return null;
    }, 400);
}

// GET /api/v1/services/<name>/lines?find=&label=<name>:<value>&around=<ms>&visits=1
// The lines the service wrote in the last day, read from Logline (service_lines): its Logs tab.
// `visits` gives the lines about it in serviceman's own log instead (service_visits), for one
// that writes none Logline has. `label`, given again for each, keeps the lines with every one of
// them; `around`, a line's time in milliseconds, gives its surroundings instead of the last day.
// 400 for a label or a time that is not one; 409 while the config does not say where Logline is,
// or serviceman writes no log file; 503 while Logline's machine is not found or not connected;
// 502 when Logline does not answer there.
async function service_lines_send(app, res, name, query)
{
    const service = app.service_by_name[name];
    if (service === undefined) {
        send_json(res, 404, {error: `no service named ${JSON.stringify(name)}`});
        return;
    }
    const labels = [];
    for (const pair of query.getAll('label').slice(0, LINES_LABELS_MAX)) {
        const found = RE_LINES_LABEL.exec(pair);
        if (found === null) {
            send_json(res, 400, {error: `a label is <name>:<value>, its name letters, digits, dots, dashes and underscores: ${JSON.stringify(pair.slice(0, 80))}`});
            return;
        }
        labels.push({name: found[1], value: found[2].slice(0, 200)});
    }
    const around = query.get('around');
    if ((around !== null) && (RE_LINES_AROUND.test(around) === false)) {
        send_json(res, 400, {error: `around is a line's time in milliseconds: ${JSON.stringify(around.slice(0, 80))}`});
        return;
    }
    const ask = {find: (query.get('find') || '').slice(0, 200), labels, around_ms: (around === null) ? null : Number(around)};
    if (query.get('visits') !== null) {
        try {
            send_json(res, 200, await service_visits(app, service, ask));
        }
        catch (error) {
            send_json(res, error.status || 500, {error: error.message});
        }
        return;
    }
    if ((app.config.logline === null) || (app.config.logline === undefined)) {
        send_json(res, 409, {error: 'Where Logline is is not set: the Logline page has the form for it'});
        return;
    }
    try {
        send_json(res, 200, await service_lines(app, {name, remotes: service.remotes || []}, ask));
    }
    catch (error) {
        send_json(res, (error.status === 503) ? 503 : 502, {error: error.message});
    }
}

// GET /api/v1/services/<name>/uptime?since=<ms>
// When it ran, slept, failed or was away since then, in spans up to now, as far back as it is read
// when `since` is left out (service_uptime_read). 400 for a time that is not one, and for a
// service that serviceman never starts; 409 while serviceman writes no log file.
async function service_uptime_send(app, res, name, query)
{
    const service = app.service_by_name[name];
    if (service === undefined) {
        send_json(res, 404, {error: `no service named ${JSON.stringify(name)}`});
        return;
    }
    if (service_never_started(service)) {
        send_json(res, 400, {error: `${name} is not started by serviceman, and it does not know when it runs`});
        return;
    }
    const since = query.get('since');
    if ((since !== null) && (RE_LINES_AROUND.test(since) === false)) {
        send_json(res, 400, {error: `since is a time in milliseconds: ${JSON.stringify(since.slice(0, 80))}`});
        return;
    }
    try {
        send_json(res, 200, await service_uptime_read(app, name, Number(since)));
    }
    catch (error) {
        send_json(res, error.status || 500, {error: error.message});
    }
}

// POST /api/v1/services (body)
// {service, forwards}: `forwards`, when given, are the forwards that are part of it, written in
// the same save and checked with it (forwards_tied_put)
async function service_create(app, req, res)
{
    const body = await body_fields(req, BODY_LIMIT_BYTES);
    const service = service_from_body(body);
    if (service === null) {
        send_json(res, 400, {error: 'the body carries no service object'});
        return;
    }
    if ((body.forwards !== undefined) && (Array.isArray(body.forwards) === false)) {
        send_json(res, 400, {error: 'forwards: the forwards that are part of it, a list'});
        return;
    }
    socket_typed(app, service);
    await config_file_mutate(app, res, function (json) {
        if (json.services.some(v => v.name === service.name)) {
            return `a service named ${JSON.stringify(service.name)} already exists`;
        }
        json.services.push(service);
        if (body.forwards !== undefined) {
            forwards_tied_put(json, service.name, service.name, body.forwards);
        }
        return null;
    });
}

// PUT /api/v1/services/<name> (body)
// A new name is refused when another service has it; an app takes the names made of its name
// with it, and one of files serviceman keeps its folder too (app_files_rename); the door rules
// that name it, its secrets and its tokens follow it (service_rename_ties), and so does what it
// stores on its machine (service_storage_rename); and what ran under the old name is stopped,
// not uninstalled (app_apply_config). {service, forwards}: `forwards`,
// when given, take the place of the forwards that are part of it (forwards_tied_put); left out,
// those stay, and come from the machine it runs on now (forwards_tied_follow).
async function service_update(app, req, res, name)
{
    const body = await body_fields(req, BODY_LIMIT_BYTES);
    const service = service_from_body(body);
    if (service === null) {
        send_json(res, 400, {error: 'the body carries no service object'});
        return;
    }
    if ((body.forwards !== undefined) && (Array.isArray(body.forwards) === false)) {
        send_json(res, 400, {error: 'forwards: the forwards that are part of it, a list'});
        return;
    }
    socket_typed(app, service);
    const refused = await folder_override_refusal(app, service);
    if (refused !== null) {
        send_json(res, 409, {error: refused});
        return;
    }
    const renamed = (service.name !== name);
    const old = app.service_by_name[name];
    let move = null;
    let ties = null;
    await config_file_mutate(app, res, function (json) {
        const at = json.services.findIndex(v => v.name === name);
        if (at === -1) {
            return `no service named ${name}`;
        }
        if (renamed && json.services.some(v => v.name === service.name)) {
            return {error: `a service named ${JSON.stringify(service.name)} already exists`, status: 409};
        }
        try {
            move = app_files_rename(app, json.services[at], service);
        }
        catch (error) {
            return {error: error.message, status: error.status};
        }
        if (body.forwards === undefined) {
            forwards_tied_follow(json, name, json.services[at], service);
        }
        else {
            forwards_tied_put(json, name, service.name, body.forwards);
        }
        json.services[at] = service;
        ties = renamed ? service_rename_ties(app, json, name, service.name) : null;
        return null;
    }, 404, async function () {
        // First: it alone may still be refused, by the machine
        const was_up = (renamed && (old !== undefined)) ? await service_storage_rename(app, old, service.name) : false;
        if (move !== null) {
            await move();
            log_event(app, 'app_files_renamed', {service: name, name: service.name});
        }
        if (ties !== null) {
            ties();
            log_event(app, 'service_renamed', {service: name, name: service.name});
        }
        return renamed ? {renamed: {[name]: service.name}, was_up: was_up ? [name] : []} : {};
    });
}

// Why a docker folder cannot keep the databases it picks, or null: its compose.override.yaml is
// the person's own, which its start would not write over, and so it would not start. Asked of
// the folder on its machine; a machine away, or a file that cannot be read now, is said by the
// next start.
async function folder_override_refusal(app, service)
{
    if ((service_compose_folder(service) === null) || (Array.isArray(service.databases) === false) || (service.databases.length === 0)) {
        return null;
    }
    const remote = app.remote_by_name[Array.isArray(service.remotes) ? service.remotes[0] : service.remote];
    if ((remote === undefined) || (remote.state.phase !== 'online')) {
        return null;
    }
    const text = await remote_file_read(app, remote, path.posix.join(service.cwd, 'compose.override.yaml')).catch(() => null);
    return docker_folder_override_refusal(text, service.cwd, remote.name);
}

// POST /api/v1/walls (body)
// A wall for another team: {from, name, title, user} makes a copy of the wall called from under
// the new name, a wall of its own (wall_copy); user is its first user, {username, password,
// email}, or null for none
async function wall_create(app, req, res)
{
    const body = await body_fields(req, BODY_LIMIT_BYTES);
    const fresh = wall_from_body(body);
    if (typeof fresh === 'string') {
        send_json(res, 400, {error: fresh});
        return;
    }
    const control = (typeof app.config.control.host === 'string') ? app.config.control.host : 'localhost';
    const domain = control.includes('.') ? control.slice(control.indexOf('.') + 1) : control;
    await config_file_mutate(app, res, function (json) {
        const entry = json.services.find(v => v.name === fresh.from);
        if (entry === undefined) {
            return `no service named ${fresh.from}`;
        }
        if (json.services.some(v => v.name === fresh.name)) {
            return {error: `a service named ${JSON.stringify(fresh.name)} already exists`, status: 409};
        }
        try {
            json.services.push(wall_copy(entry, fresh, domain));
        }
        catch (error) {
            return {error: error.message, status: error.status};
        }
        return null;
    }, 404);
}

// {from, name, title, user} of a new wall as the page sends it, or the sentence that refuses it
function wall_from_body(body)
{
    if ((typeof body.from !== 'string') || (body.from === '') || (typeof body.name !== 'string') || (body.name === '')) {
        return 'the body names the wall copied and the new one: {"from": "authwall", "name": "authwall-team-a", "title": "team A", "user": null}';
    }
    const title = (typeof body.title === 'string') ? body.title.trim() : '';
    if ((body.user === undefined) || (body.user === null)) {
        return {from: body.from, name: body.name, title, user: null};
    }
    const user = body.user;
    const fields = ['username', 'password', 'email'].map(v => ((typeof user[v] === 'string') ? user[v] : ''));
    if (fields[1] === '') {
        return 'its first user needs a password';
    }
    if ((fields[0] === '') && (fields[2] === '')) {
        return 'its first user needs a name or an email';
    }
    return {from: body.from, name: body.name, title, user: {username: fields[0], password: fields[1], email: fields[2]}};
}

// DELETE /api/v1/services/<name>
// The forwards that are part of it go with it, and the answer names them: forwards_removed
async function service_delete(app, req, res, name)
{
    let forwards_removed = [];
    await config_file_mutate(app, res, function (json) {
        const at = json.services.findIndex(v => v.name === name);
        if (at === -1) {
            return `no service named ${name}`;
        }
        json.services.splice(at, 1);
        boards_app_remove(json, name);
        forwards_removed = forwards_tied_put(json, name, name, []);
        return null;
    }, 404, async function () {
        return {said: {forwards_removed}};
    });
}

// The forwards that are part of a service, `before` its name in the file, replaced by `forwards`
// under its name now, `after`: where the first of them was, or at the end. Every other forward
// stays as it was, where it was. Answers the labels of those taken out.
function forwards_tied_put(json, before, after, forwards)
{
    const kept = [];
    const out = [];
    let at = null;
    for (const item of (Array.isArray(json.forwards) ? json.forwards : [])) {
        if ((item === null) || (typeof item !== 'object') || (item.service !== before)) {
            kept.push(item);
            continue;
        }
        out.push(item.label);
        if (at === null) {
            at = kept.length;
        }
    }
    if ((out.length === 0) && (forwards.length === 0)) {
        return out;
    }
    if (at === null) {
        at = kept.length;
    }
    const tied = forwards.map(v => (((v === null) || (typeof v !== 'object') || Array.isArray(v)) ? v : Object.assign({}, v, {service: after})));
    const forwards_now = kept.slice(0, at).concat(tied, kept.slice(at));
    if (forwards_now.length === 0) {
        delete json.forwards;
    }
    else {
        json.forwards = forwards_now;
    }
    return out;
}

// A program moved to another machine brings its port over from there: each forward that is part
// of it and came from the one machine it ran on comes from the one it runs on now. A list of
// machines or a tag, before or after, is no one machine, and its forwards stay as they are.
function forwards_tied_follow(json, name, before, after)
{
    const machine_before = service_machine(before);
    const machine_after = service_machine(after);
    if ((machine_before === null) || (machine_after === null) || (machine_before === machine_after)) {
        return;
    }
    for (const item of (Array.isArray(json.forwards) ? json.forwards : [])) {
        if ((item !== null) && (typeof item === 'object') && (item.service === name) && (item.from !== null) && (typeof item.from === 'object') && (item.from.remote === machine_before)) {
            item.from = Object.assign({}, item.from, {remote: machine_after});
        }
    }
}

// The one machine a service of the config file names, or null for none, a list or a tag
function service_machine(service)
{
    const remotes = Array.isArray(service.remotes) ? service.remotes : [service.remote];
    if ((remotes.length !== 1) || (typeof remotes[0] !== 'string') || remotes[0].startsWith('#')) {
        return null;
    }
    return remotes[0];
}

// POST /api/v1/load-tests (body)
async function load_test_create(app, req, res)
{
    const test = load_test_from_body(await body_fields(req, BODY_LIMIT_BYTES));
    await config_file_mutate(app, res, function (json) {
        json.load_tests = json.load_tests || [];
        if (json.load_tests.some(v => v.name === test.name)) {
            return `a load test named ${JSON.stringify(test.name)} already exists`;
        }
        json.load_tests.push(test);
        return null;
    });
}

// PUT /api/v1/load-tests/<name> (body)
async function load_test_update(app, req, res, name)
{
    const test = load_test_from_body(await body_fields(req, BODY_LIMIT_BYTES));
    await config_file_mutate(app, res, function (json) {
        const at = (json.load_tests || []).findIndex(v => v.name === name);
        if (at === -1) {
            return `no load test named ${name}`;
        }
        json.load_tests[at] = test;
        return null;
    }, 404);
}

// DELETE /api/v1/load-tests/<name>
async function load_test_delete(app, res, name)
{
    await config_file_mutate(app, res, function (json) {
        const at = (json.load_tests || []).findIndex(v => v.name === name);
        if (at === -1) {
            return `no load test named ${name}`;
        }
        json.load_tests.splice(at, 1);
        if (json.load_tests.length === 0) {
            delete json.load_tests;
        }
        return null;
    }, 404);
}

// POST /api/v1/load-tests/<name>/run
// POST /api/v1/load-tests/<name>/stop
async function load_test_act(app, res, name, action)
{
    const test = app.config.load_tests.find(v => v.name === name);
    if (test === undefined) {
        send_json(res, 404, {error: `no load test named ${name}`});
        return;
    }
    const going = app.load_test_runs.find(v => (v.test === name) && (v.ended_at === null));
    if (action === 'stop') {
        if (going === undefined) {
            send_json(res, 409, {error: `${name} is not running`});
            return;
        }
        send_json(res, 202, {id: going.id});
        await load_test_stop(app, going).catch(function (error) {
            log_event(app, 'control_error', {test: name, reason: error.message});
        });
        return;
    }
    if (going !== undefined) {
        send_json(res, 409, {error: `${name} is running already`});
        return;
    }
    send_json(res, 202, {id: load_test_run(app, test).id});
}

// GET /api/v1/load-test-runs/<id>/log
// Everything k6 printed in one run: as far as it got while it runs, the file once it is over
async function load_test_log_send(app, res, id)
{
    const run = app.load_test_runs.find(v => v.id === id);
    if (run === undefined) {
        send_json(res, 404, {error: `no load test run ${id}`});
        return;
    }
    let text;
    if (run.ended_at === null) {
        text = `${run.lines.join('\n')}\n`;
    }
    else {
        try {
            text = await fs.promises.readFile(load_test_log_path(app, id), 'utf8');
        }
        catch {
            send_json(res, 404, {error: 'no log was kept for this run'});
            return;
        }
    }
    res.writeHead(200, {'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store'});
    res.end(text);
}

// The fields a load test has in the config, and nothing else the page sent
function load_test_from_body(body)
{
    const out = {name: body.name, service: body.service, remote: body.remote};
    if ((typeof body.url === 'string') && (body.url.trim() !== '')) {
        out.url = body.url.trim();
    }
    out.vus = body.vus;
    out.duration = body.duration;
    for (const name of ['p95_ms', 'errors_pct']) {
        if ((body[name] !== undefined) && (body[name] !== null) && (body[name] !== '')) {
            out[name] = body[name];
        }
    }
    return out;
}

// POST /api/v1/join (body)
// Who may add themselves: the whole `join` block at once, or null for nobody
async function join_save(app, req, res)
{
    const body = await body_fields(req, BODY_LIMIT_BYTES);
    const join = ((body.join === undefined) || (body.join === null)) ? null : object_from_body(body, 'join');
    await config_file_mutate(app, res, function (json) {
        if (join === null) {
            delete json.join;
            return null;
        }
        json.join = join;
        return null;
    });
}

// POST /api/v1/remotes (body)
async function remote_create(app, req, res)
{
    const remote = object_from_body(await body_fields(req, BODY_LIMIT_BYTES), 'remote');
    if (remote === null) {
        send_json(res, 400, {error: 'the body carries no remote object'});
        return;
    }
    await config_file_mutate(app, res, function (json) {
        if (json.remotes === undefined) {
            // The machines come before what runs on them, so the file stays readable
            const services = json.services;
            delete json.services;
            json.remotes = [];
            json.services = services;
        }
        if (json.remotes.some(v => v.name === remote.name)) {
            return `a remote named ${JSON.stringify(remote.name)} already exists`;
        }
        json.remotes.push(remote);
        return null;
    });
}

// PUT /api/v1/remotes/<name> (body)
// A new name takes along what the state folder keeps under the old one (remote_rename_ties)
async function remote_update(app, req, res, name)
{
    const remote = object_from_body(await body_fields(req, BODY_LIMIT_BYTES), 'remote');
    if (remote === null) {
        send_json(res, 400, {error: 'the body carries no remote object'});
        return;
    }
    await config_file_mutate(app, res, function (json) {
        const at = (json.remotes || []).findIndex(v => v.name === name);
        if (at === -1) {
            return `no remote named ${name}`;
        }
        json.remotes[at] = remote;
        return null;
    }, 404, function () {
        if (remote.name !== name) {
            remote_rename_ties(app, name, remote.name);
            log_event(app, 'remote_renamed', {remote: name, name: remote.name});
        }
    });
}

// PUT /api/v1/remotes/<name>/kind {"kind": "laptop"}
// What a machine is drawn as, for every page and browser; it is not the config's, so nothing reloads
async function remote_kind_put(app, req, res, name)
{
    if (app.remote_by_name[name] === undefined) {
        send_json(res, 404, {error: `no remote named ${JSON.stringify(name)}`});
        return;
    }
    const body = await body_fields(req, BODY_LIMIT_BYTES);
    if (remote_kind_of.KINDS.includes(body.kind) === false) {
        send_json(res, 400, {error: `kind is one of ${remote_kind_of.KINDS.join(', ')}`});
        return;
    }
    remote_kind_of.set(app, name, body.kind);
    send_json(res, 200, {name, kind: body.kind});
}

// PUT /api/v1/remotes/<name>/logs (body)
// {"logs": "all"} sends every container's output on that machine to Logline, {"logs": "off"}
// sends none; "dirs" is the list of folders read besides, [{path, service}]. Either may come
// alone. Written into its entry in the config; off, and no folders, is what an entry without
// them means.
async function remote_logs_put(app, req, res, name)
{
    const json = await body_fields(req, BODY_LIMIT_BYTES);
    if ((json === null) || (typeof json !== 'object') || ((json.logs !== undefined) && (json.logs !== 'all') && (json.logs !== 'off')) || ((json.logs === undefined) && (json.dirs === undefined))) {
        send_json(res, 400, {error: '{"logs": "all"} or {"logs": "off"}, and "dirs": [{"path": …, "service": …}]'});
        return;
    }
    await config_file_mutate(app, res, function (config) {
        const found = (config.remotes || []).find(v => v.name === name);
        if (found === undefined) {
            return `no remote named ${name}`;
        }
        if (json.logs === 'all') {
            found.logs = 'all';
        }
        else if (json.logs === 'off') {
            delete found.logs;
        }
        if (Array.isArray(json.dirs) && (json.dirs.length > 0)) {
            // Checked with the rest of the config when it is read back: a wrong path is refused
            // there, with where it is wrong
            found.log_dirs = json.dirs.map(v => ((v.service === undefined) || (v.service === null) || (v.service === '')) ? {path: v.path} : {path: v.path, service: v.service});
        }
        else if (json.dirs !== undefined) {
            delete found.log_dirs;
        }
        return null;
    }, 404);
}

// DELETE /api/v1/remotes/<name>
// A service that names the remote keeps it alive: the whole config is read again before it is
// written, and it refuses to lose a remote something needs
async function remote_delete(app, req, res, name)
{
    await config_file_mutate(app, res, function (json) {
        const at = (json.remotes || []).findIndex(v => v.name === name);
        if (at === -1) {
            return `no remote named ${name}`;
        }
        // The whole config is read again after this, and it would refuse a service that names
        // a machine which is no longer there — with a word about the service, which is not
        // what the person pressing Remove on a machine is looking at. So it is said here,
        // about the machine, and names what is keeping it.
        const named = (json.services || []).filter(v => service_names_remote(v, name)).map(v => v.name);
        if (named.length > 0) {
            return {
                status: 409,
                error: `${name} is where ${named.join(', ')} ${(named.length === 1) ? 'runs' : 'run'} — say where ${(named.length === 1) ? 'it runs' : 'they run'} instead, then take the machine away`,
                // The services by name as well as in the sentence, so the page can offer to
                // open them rather than leaving somebody to find them
                services: named,
            };
        }
        // Remembered before it goes: the machine may be asleep, and when it wakes it is owed
        // the reason its token stopped working
        remote_removed_add(app, json.remotes[at]);
        json.remotes.splice(at, 1);
        return null;
    }, 404);
}

// Whether a service in the config file names this machine. A tag is not a name: a service
// asking for #ui does not keep one machine alive.
function service_names_remote(service, name)
{
    if (service.remote === name) {
        return true;
    }
    return Array.isArray(service.remotes) && service.remotes.includes(name);
}

// GET /api/v1/forwards
// The forwards as the config file writes them, for a list to be changed and written back whole.
// An agent's token gets the ones of its machines alone (forward_token_refusal). Beside them, the
// sources of what shows up on serviceman itself (forward_sources), to be read and not written.
async function forwards_send(app, req, res)
{
    if (app.config.path === undefined) {
        send_json(res, 400, {error: 'serviceman runs without a config file'});
        return;
    }
    const json = JSON.parse(await fs.promises.readFile(app.config.path, 'utf8'));
    const forwards = Array.isArray(json.forwards) ? json.forwards : [];
    const token = req.control_token;
    send_json(res, 200, {
        forwards: (token === undefined) ? forwards : forwards.filter(v => (forward_token_refusal(v, token) === null)),
        sources: forward_sources(forwards, token),
    });
}

// Where each socket or port of serviceman's own comes from, for a program that carries the same
// on to a machine: {socket or port, from} of every forward on that shows up here, `from` as the
// config writes it; a token's, those whose `from` is on a machine it sees. One with `from.host`
// is listed as it is, though a token may not carry it (forward_token_refusal).
function forward_sources(forwards, token)
{
    const out = [];
    for (const item of forwards) {
        if ((item === null) || (typeof item !== 'object') || (item.off === true) || (item.to === null) || (typeof item.to !== 'object') || (item.to.here !== true) || (item.from === null) || (typeof item.from !== 'object')) {
            continue;
        }
        if ((token !== undefined) && (token.remotes.includes('*') === false) && (token.remotes.includes(item.from.remote) === false)) {
            continue;
        }
        out.push(Object.assign((item.to.socket === undefined) ? {port: item.to.port} : {socket: item.to.socket}, {from: item.from}));
    }
    return out;
}

// PUT /api/v1/forwards {"forwards": [...]}
// The whole list, as the page edits it: written to the config, and the machines told. An
// agent's token writes the list GET gave it: its forwards take the place of the ones of its
// machines, and every other forward stays as it was, where it was. What the token adds or
// changes says it asked for it (forwards_asked_by).
async function forwards_put(app, req, res)
{
    const body = await body_fields(req, BODY_LIMIT_BYTES);
    if (Array.isArray(body.forwards) === false) {
        send_json(res, 400, {error: 'forwards: a list is required'});
        return;
    }
    const token = req.control_token;
    if (token !== undefined) {
        for (let i = 0; i < body.forwards.length; i++) {
            const refused = forward_token_refusal(body.forwards[i], token);
            if (refused !== null) {
                log_event(app, 'control_token_refused', {client: req.socket.remoteAddress, token: token.label, method: req.method, path: url_logged(req.url), reason: refused});
                send_json(res, 403, {error: `forwards[${i}]: the token ${JSON.stringify(token.label)} ${refused}`});
                return;
            }
        }
    }
    await config_file_mutate(app, res, function (json) {
        const forwards = (token === undefined) ? body.forwards : forwards_of_token(json.forwards, forwards_asked_by(json.forwards, body.forwards, token), token);
        if (forwards.length === 0) {
            delete json.forwards;
            return null;
        }
        json.forwards = forwards;
        return null;
    });
}

// GET /api/v1/boards
// The app boards as the config file writes them, for the list to be changed and written back
// whole. The owner's alone: a board opens apps on a machine (control_route_right names no token
// right for it).
async function boards_send(app, req, res)
{
    if (app.config.path === undefined) {
        send_json(res, 400, {error: 'serviceman runs without a config file'});
        return;
    }
    const json = JSON.parse(await fs.promises.readFile(app.config.path, 'utf8'));
    send_json(res, 200, {boards: Array.isArray(json.boards) ? json.boards : []});
}

// PUT /api/v1/boards {"boards": [...]}
// The whole list, as the page edits it at each drop: the config is checked with it before it
// is written (config_file_mutate), and each machine is told its door table (doors_tell), its
// boards' names and ports in it
async function boards_put(app, req, res)
{
    const body = await body_fields(req, BODY_LIMIT_BYTES);
    if (Array.isArray(body.boards) === false) {
        send_json(res, 400, {error: 'boards: a list is required'});
        return;
    }
    await config_file_mutate(app, res, function (json) {
        if (body.boards.length === 0) {
            delete json.boards;
            return null;
        }
        json.boards = body.boards;
        return null;
    });
}

// GET /api/v1/mounts
// The mounts as the config file writes them, for a list to be changed and written back whole.
// The owner's alone: a mount reaches into a machine's files (control_route_right names no token
// right for it).
async function mounts_send(app, req, res)
{
    if (app.config.path === undefined) {
        send_json(res, 400, {error: 'serviceman runs without a config file'});
        return;
    }
    const json = JSON.parse(await fs.promises.readFile(app.config.path, 'utf8'));
    send_json(res, 200, {mounts: Array.isArray(json.mounts) ? json.mounts : []});
}

// PUT /api/v1/mounts {"mounts": [...]}
// The whole list, as GET gave it and changed: the config is checked with it before it is
// written (config_file_mutate), and each machine is told its own (mounts_tell)
async function mounts_put(app, req, res)
{
    const body = await body_fields(req, BODY_LIMIT_BYTES);
    if (Array.isArray(body.mounts) === false) {
        send_json(res, 400, {error: 'mounts: a list is required'});
        return;
    }
    await config_file_mutate(app, res, function (json) {
        if (body.mounts.length === 0) {
            delete json.mounts;
            return null;
        }
        json.mounts = body.mounts;
        return null;
    });
}

// A token's list with `by` written by serviceman, never taken from the token: a forward it sends
// back as it was keeps the `by` it had, the owner's none; one it adds or changes is the token's
function forwards_asked_by(before, own, token)
{
    const had = (Array.isArray(before) ? before : []).filter(v => (forward_token_refusal(v, token) === null));
    return own.map(function (item) {
        if ((item === null) || (typeof item !== 'object') || Array.isArray(item)) {
            return item;
        }
        const out = Object.assign({}, item);
        delete out.by;
        const same = had.find(v => (json_sorted(Object.assign({}, v, {by: undefined})) === json_sorted(out)));
        if (same === undefined) {
            out.by = {token: token.id, label: token.label};
        }
        else if (same.by !== undefined) {
            out.by = same.by;
        }
        return out;
    });
}

// JSON with every object's keys in order, so two forwards written in another order compare the same
function json_sorted(value)
{
    return JSON.stringify(value, function (key, v) {
        if ((v === null) || (typeof v !== 'object') || Array.isArray(v)) {
            return v;
        }
        return Object.fromEntries(Object.keys(v).sort().map(vv => [vv, v[vv]]));
    });
}

// The config's forwards with a token's own put in the place of the ones of its machines: where
// the first of them was, or at the end when it had none
function forwards_of_token(before, own, token)
{
    const kept = [];
    let at = null;
    for (const item of (Array.isArray(before) ? before : [])) {
        if (forward_token_refusal(item, token) !== null) {
            kept.push(item);
        }
        else if (at === null) {
            at = kept.length;
        }
    }
    if (at === null) {
        at = kept.length;
    }
    return kept.slice(0, at).concat(own, kept.slice(at));
}

// The one shape the form sends: {service: {...}} with a plain object inside
function service_from_body(body)
{
    return object_from_body(body, 'service');
}

function object_from_body(body, name)
{
    if ((body === null) || (typeof body[name] !== 'object') || (body[name] === null) || Array.isArray(body[name])) {
        return null;
    }
    return body[name];
}

// Reads the config file, lets the caller change it, refuses anything the validator refuses,
// then writes the file and applies it to the running app. `prepare`, when given, runs once the
// new config is found good and before it is written: what has to be on disk for it (an app's
// folder under its new name)
function config_file_mutate(app, res, change, miss_status, prepare)
{
    return config_locked(app, () => config_file_write(app, res, change, miss_status, prepare));
}

async function config_file_write(app, res, change, miss_status, prepare)
{
    if (app.config.path === undefined) {
        send_json(res, 400, {error: 'serviceman runs without a config file'});
        return;
    }
    const text = await fs.promises.readFile(app.config.path, 'utf8');
    const json = JSON.parse(text);
    json.services = json.services || [];
    const miss = change(json);
    if (miss !== null) {
        // A refusal is a sentence, and sometimes a status of its own: what is not there is a
        // 404, what is there and in use is not
        const said = (typeof miss === 'string') ? {error: miss, status: miss_status} : miss;
        send_json(res, said.status || miss_status || 400, Object.assign({error: said.error}, (said.services === undefined) ? {} : {services: said.services}));
        return;
    }
    const moving = service_move_refusal(app, text, json);
    if (moving !== null) {
        send_json(res, 409, {error: moving});
        return;
    }
    let config;
    try {
        config = config_from_file(app, json);
    }
    catch (error) {
        send_json(res, 400, {error: error.message});
        return;
    }
    // What prepare gives goes on to the apply: a service renamed, so its old name is not taken
    // for one removed
    let prepared = {};
    if (prepare !== undefined) {
        try {
            prepared = (await prepare()) || {};
        }
        catch (error) {
            send_json(res, (error.status === undefined) ? 500 : error.status, {error: error.message});
            return;
        }
    }
    await config_file_save(app.config.path, `${JSON.stringify(json, null, 4)}\n`);
    const applied = await app_apply_config(app, config, prepared);
    // What prepare has to say beside what was applied: the forwards a removed service took along
    send_json(res, 200, Object.assign({ok: true, restart_needed: applied.restart_needed, notes: applied.notes}, prepared.said));
}

// A socket of serviceman's own side, as the page says it, data/sockets/va.sock, is the file
// sockets/va.sock of its state folder (socket_place): written so, it is never data/data/…
function socket_typed(app, service)
{
    const machine = (service.remote !== undefined) || (Array.isArray(service.remotes) && (service.remotes.length > 0));
    if ((service.type === 'external') && (typeof service.socket === 'string') && (machine === false)) {
        service.socket = socket_place.typed(app, service.socket.trim());
    }
}

// The reason the text cannot be a serviceman config, or null for a fine one
function config_refused(app, text)
{
    try {
        config_from_file(app, JSON.parse(text));
        return null;
    }
    catch (error) {
        return error.message;
    }
}

function text_hash(text)
{
    return crypto.createHash('sha1').update(text).digest('hex').slice(0, 12);
}

// No token, or one nobody holds: a browser gets the page that asks for the owner's, anything
// else a 401 that says what is wanted
function token_refuse(app, req, res, url)
{
    log_event(app, 'control_token_refused', {client: req.socket.remoteAddress, method: req.method, path: url_logged(req.url), reason: (req.headers.authorization === undefined) && (req.headers.cookie === undefined) ? 'no_token' : 'unknown_token'});
    if (wants_html(req) && (url.pathname.startsWith('/api/') === false)) {
        render_sign_in_page(res);
        return;
    }
    send_json(res, 401, {error: 'the control door wants a token: Authorization: Bearer <token>'});
}

// An agent's token goes on only with one of its rights, on one of its machines; otherwise it
// gets a 403 that says which right was missing. The status it gets is its own, cut down to its
// machines, and answered here.
function token_allowed(app, req, res, url, token)
{
    const right = control_route_right(req.method, url.pathname);
    const refused = control_token_refusal(right, token);

    // Refused or not, what it asked and how that went is in the token's history
    const live = token_use_request(app, token, req, res, right, (refused !== null));
    if (refused !== null) {
        log_event(app, 'control_token_refused', {client: req.socket.remoteAddress, token: token.label, method: req.method, path: url_logged(req.url), reason: refused});
        send_json(res, 403, {error: `the token ${JSON.stringify(token.label)} ${refused}`});
        return false;
    }
    // The routes it goes on to keep it within what it may: the file manager within its folder
    req.control_token = token;
    // Revoked or changed while this is open, it is cut (control_token_sweep)
    control_token_live(app, token, right, req.socket, res, live);
    // A token let in asks serviceman's own API, whose query is a folder or a machine, never a
    // secret: the line keeps it, since what was read is what the line is for
    log_event(app, 'control_token_used', {token: token.label, method: req.method, path: req.url});
    if (right.right === 'status') {
        send_json(res, 200, control_token_status(app, token));
        return false;
    }
    return true;
}

// GET /api/v1/logline/place
// Where Logline runs, and which of its files there are not the ones this serviceman carries;
// what keeps it from being found, said as the error
async function logline_place_answer(app, res)
{
    let place;
    let files;
    try {
        place = await logline_place(app);
        files = await logline_compare(app, place);
    }
    catch (error) {
        send_json(res, 409, {error: error.message});
        return;
    }
    send_json(res, 200, {
        remote: place.remote.name,
        project: place.project,
        dir: place.dir,
        files: files.map(v => ({path: v.path, state: v.state})),
        differs: files.filter(v => v.state !== 'same').length,
    });
}

// GET /api/v1/logline/days
// What each day of lines takes in Logline, as Logline's /days says it with the admin token;
// what keeps it from being asked, or Logline's refusal, said as the error
async function logline_days_answer(app, res)
{
    if (app.config.logline === null) {
        send_json(res, 409, {error: 'the config has no logline: say where Logline is first'});
        return;
    }
    try {
        send_json(res, 200, await logline_admin_call(app, 'GET', new URL('/days', app.config.logline.endpoint)));
    }
    catch (error) {
        send_json(res, 409, {error: error.message});
    }
}

// POST /api/v1/logline/days/forget (body)
// {before: '2026-10-17'}: every day of lines before that one dropped in Logline, for good.
// Logline checks the day and answers what went:
//
//     {before, dropped: [{day, rows, bytes}], rows, bytes}
async function logline_days_forget(app, req, res)
{
    const body = await body_fields(req, BODY_LIMIT_BYTES);
    const before = String(((body === null) || (body.before === undefined) || (body.before === null)) ? '' : body.before);
    if (/^\d{4}-\d{2}-\d{2}$/.test(before) === false) {
        send_json(res, 400, {error: 'before: a day, 2026-10-17'});
        return;
    }
    if (app.config.logline === null) {
        send_json(res, 409, {error: 'the config has no logline: say where Logline is first'});
        return;
    }
    let done;
    try {
        done = await logline_admin_call(app, 'POST', new URL('/days/forget', app.config.logline.endpoint), {before});
    }
    catch (error) {
        log_event(app, 'logline_days_forget_error', {before, reason: error.message});
        send_json(res, 409, {error: error.message});
        return;
    }
    log_event(app, 'logline_days_forgotten', {before, days: done.dropped.length, rows: done.rows, bytes: done.bytes});
    send_json(res, 200, done);
}

// POST /api/v1/logline/update
// Logline on its machine made the same as here, answered as it goes: one JSON object a line,
// {step, steps, name, text} or {text}, and last {end: done | failed, said}, as the Docker
// module's long actions answer
async function logline_update_answer(app, res)
{
    res.writeHead(200, {'content-type': 'application/x-ndjson; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff'});
    log_event(app, 'logline_update_begin', {});
    try {
        const done = await logline_update(app, function (value) {
            res.write(`${JSON.stringify(value)}\n`);
        });
        res.end(`${JSON.stringify({end: 'done', said: done.said})}\n`);
    }
    catch (error) {
        log_event(app, 'logline_update_error', {reason: error.message});
        res.end(`${JSON.stringify({end: 'failed', said: error.message})}\n`);
    }
}

// One problem as the page shows it: since when it is known, the moment it began where that is
// known and the moment it was first seen where not
function view_from_problem(problem)
{
    return {
        key: problem.key,
        kind: problem.kind,
        remote: problem.remote,
        service: (problem.service === undefined) ? null : problem.service,
        subject: problem.subject,
        cause: problem.cause,
        fix: problem.fix,
        // The tab of its machine's page that mends it, and the container there it is about; null
        // where the page of the service, or the machine's own, is the one to open
        tab: (problem.tab === undefined) ? null : problem.tab,
        container: (problem.container === undefined) ? null : problem.container,

        // The page that mends it, {text, href}, null where nothing does
        link: (problem.link === undefined) ? null : problem.link,
        // What its card mends it with, a click away: 'restart' (the machine), or null
        mend: (problem.mend === 'restart') ? 'restart' : null,
        // warn: something to look at that holds nothing back yet; bad otherwise
        level: (problem.level === 'warn') ? 'warn' : 'bad',
        since: (problem.since === null) ? problem.first_seen : problem.since,
    };
}

// Why the apps' own ports answer http, {why, said, fix, link}, as Health says it, but from the
// first ask on rather than after two checks; said is tailscale's own refusal, null when nothing
// was asked of it (the tailnet gives no certificates, tailnet_cert_read); null while they
// answer https or nothing is known, and while the owner has it said on the Tailscale page alone
// ("apps": {"http_said": false}; tailscale_view says it there)
function https_off_of(app)
{
    if (app.config.apps.http_said === false) {
        return null;
    }
    const found = problems_of_tailnet_cert(app);
    if (found.length === 0) {
        return null;
    }
    return {why: found[0].why, said: app.tailnet_cert.error, fix: found[0].fix, link: found[0].link};
}

// Whether the page says a problem found: every one, but the apps' tailnet links over http while
// the owner has that said on the Tailscale page alone ("apps": {"http_said": false}), or has the
// apps off the tailnet ("ports": null), both from the moment the switch is saved rather than at
// the next check. Unsaid, it is still found and logged, so switched back on it shows again at
// once, since when it began
function is_problem_said(app, problem)
{
    // A copy that was stopped or started anew since the look is not the one that gave no answer
    if (problem.key.startsWith('service_silent:') && (health_seen_now(app).items.has(problem.key.replace('service_silent:', 'service:')) === false)) {
        return false;
    }
    return (problem.kind !== 'tailnet') || ((app.config.apps.http_said !== false) && (app.config.apps.ports !== null));
}

function state_from_app(app)
{
    const now = Date.now();
    // Stopped by hand: nothing but a start by hand starts it again (services_held)
    const held = services_held(app);
    const heard = health_seen_now(app);
    const services = [];
    for (const service of app.services) {
        services.push(Object.assign(view_from_service(service, now, heard), {held: held.has(service.name), move: service_move_view(app, service.name)}));
    }
    // Each machine as the page draws it, and whether serviceman itself runs there, which the
    // Updates page says before Install: that machine goes last, alone
    const remotes = [];
    for (const remote of app.remotes) {
        remotes.push(Object.assign(view_from_remote(remote, now, app.config.logline), {serviceman_here: serviceman_here(app, remote), kind: remote_kind_of(app, remote.name), work: remote_is_busy(app, remote, services)}));
    }
    const logline = (app.config.logline === null) ? null : {
        endpoint: app.config.logline.endpoint,
        ui: app.config.logline.ui,
        viewer: logline_viewer_of(app.config.logline),
        admin: app.config.logline.admin,
        admin_kept: secrets_read(app).global[app.config.logline.admin] !== undefined,
    };
    const problems = worst_first(Array.from(app.problems.values()).filter(v => v.shown && is_problem_said(app, v)).map(view_from_problem));
    const forwards = app.config.forwards.map(v => view_from_forward(app, v));
    const agent_built = agent_bundle.built_at();
    const security = security_view(app, remotes, now);
    const health = health_from_views({now, agent_built, logline, services, remotes, forwards, problems, security}, heard);
    return {
        now,
        started_at: app.started_at,
        // Which serviceman this is, for the header after its name: the version in its package.json
        serviceman: {version: package_json.version},
        // The agent this host serves: a machine running an older one is a machine to update
        agent_built,
        listen: app.config.listen,
        control: app.config.control,
        // The policy every service starts from, as the config has it
        defaults: app.config.defaults,
        // The domain the apps sent to serviceman are named under, null for none
        apps: app.config.apps,
        // Each app's own port, by app: {port, error}, error null for one that listens
        app_ports: app_ports_view(app),
        // serviceman's own name on the tailnet, which a new agent is told to dial; null off one.
        // `https` while the apps' own ports answer https on the tailnet's certificate for it;
        // `https_off` why they do not, as Health says it, at once, for each app's tailnet link
        tailnet: {name: tailnet_name_read.known(), https: (app.tailnet_cert.context !== null) && (app.tailnet_cert.domain === tailnet_name_read.known()), https_off: https_off_of(app)},
        // Whether a machine may add itself, and what it may claim — never the token itself
        join: (app.config.join === null) ? null : {tags_allowed: app.config.join.tags_allowed, name_prefix: app.config.join.name_prefix},
        // Where Logline is, and whether its admin token is kept — never the token itself
        logline,
        services,
        remotes,
        // What is wrong now, the oldest first: what the last check found and has seen twice
        problems,
        // How everything is, the good with the bad: the Health page
        health,
        // What each machine leaves open to harm, as the last look at it found: the Security page
        security,
        forwards,
        // Folders of one machine mounted on another, each where it stands (view_from_mount)
        mounts: app.config.mounts.map(v => view_from_mount(app, v)),
        // The app boards, as the config has them: each published on its machines, by localhost
        boards: app.config.boards,
        // Where a forward that shows up on serviceman itself puts its socket file
        state_dir: app.state_dir,
        // What k6 is sent at, each with the address it asks, and the runs so far, oldest first
        load_tests: app.config.load_tests.map(v => Object.assign({}, v, {url_asked: load_test_url(app, v)})),
        // A run's lines are its log, asked for when opened; one going shows its last few
        load_test_runs: app.load_test_runs.map(v => Object.assign({}, v, {lines: (v.ended_at === null) ? v.lines.slice(-40) : []})),
    };
}

// Each app's own port as it is now (app_ports_here), for its card and its page to link to it
function app_ports_view(app)
{
    const out = {};
    for (const name of Object.keys(app.app_ports_here)) {
        const found = app.app_ports_here[name];
        out[name] = {port: found.port, error: found.error};
    }
    return out;
}

handle_control_request.transfers_of = transfers_of;

module.exports = handle_control_request;
