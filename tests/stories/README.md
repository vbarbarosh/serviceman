# Stories

Each story is one small use of serviceman, what a person wants to do with it, told in a few
lines. `<name>.md` says the use, what is expected and why; `<name>.test.js` walks it against
serviceman run as a person runs it, from a config file of its own, with its remotes dialled
in (`story_rig.js`), so every story is checked each time the tests run. A new use gets a story
of its own, and a change to how serviceman works is weighed against them.

- Abe copies his films and his photos from an old server to a new one, a night's work, and
  serviceman is restarted in the middle of the films: both copies are on the list as they were,
  go on by themselves from the part they had reached, and arrive whole →
  `copies_between_two_servers_go_on_after_serviceman_is_restarted.md`, `copies_between_two_servers_go_on_after_serviceman_is_restarted.test.js`
- Ann adds her VPS only to watch it: it is online with its hostname, CPUs, memory and disk,
  how busy and how free they are, nothing is started on it, and an agent with a token no
  remote holds is refused →
  `vps_added_only_to_watch_shows_its_numbers.md`, `vps_added_only_to_watch_shows_its_numbers.test.js`
- Bea adds her docker image as a service on her VPS: nothing starts until the first visit,
  which is answered; left quiet it is stopped, and the next visit wakes it →
  `docker_image_starts_on_the_first_visit_and_sleeps_when_idle.md`, `docker_image_starts_on_the_first_visit_and_sleeps_when_idle.test.js`
- Cleo adds her app's dev server, a program on her laptop: the first visit starts it in its
  folder, and Stop ends it with the builder it started →
  `program_on_the_laptop_answers_on_its_name_and_stop_ends_it.md`, `program_on_the_laptop_answers_on_its_name_and_stop_ends_it.test.js`
- Dan gives his dashboard, already running, an address: it is answered there, serviceman
  starts nothing for it and refuses Start, and the address outlives the dashboard going down →
  `running_dashboard_gets_an_address_and_nothing_else.md`, `running_dashboard_gets_an_address_and_nothing_else.test.js`
- Ed adds his recipes app with the port he remembers, and it takes another: its page says which
  within seconds, and one press of **Use port** puts it in its settings and brings the app up →
  `program_told_the_wrong_port_says_the_right_one_and_a_press_takes_it.md`, `program_told_the_wrong_port_says_the_right_one_and_a_press_takes_it.test.js`
- Eve's notes app is a program on her VPS, answered at the VPS's own door: it sleeps when
  quiet, and with her laptop closed, serviceman stopped, the next visit there wakes it →
  `program_on_the_vps_wakes_at_its_door_with_the_laptop_closed.md`, `program_on_the_vps_wakes_at_its_door_with_the_laptop_closed.test.js`
- Finn keeps his shop on his VPS as a folder with its compose.yaml: serviceman.json keeps only
  the folder and the address, the first visit runs `docker compose up -d` there, and left quiet
  `docker compose stop` puts it to sleep →
  `docker_folder_starts_with_compose_up_and_sleeps_with_compose_stop.md`, `docker_folder_starts_with_compose_up_and_sleeps_with_compose_stop.test.js`
- Greta's VPS has podman and no docker: her notes app, a folder with `bin/configure`, `bin/build` and
  `bin/run`, runs there in the image it names as it would on docker, sleeps, wakes and outlives a
  restart of the agent, and where catatonit is missing its first visit says how to install it →
  `app_folder_in_an_image_runs_on_a_vps_with_podman.md`, `app_folder_in_an_image_runs_on_a_vps_with_podman.test.js`
- Gus runs his echo app from a folder he keeps by hand, `docker-compose.yml` with nothing for
  serviceman in it, and already started: added by hand, serviceman takes the container compose
  named as it runs, puts it to sleep when quiet, and with his laptop closed the remote's door
  wakes it with `docker compose up -d` →
  `docker_folder_already_running_is_taken_as_it_is_and_wakes_at_its_door.md`, `docker_folder_already_running_is_taken_as_it_is_and_wakes_at_its_door.test.js`
- Hana sends the next version of her blog, a docker folder on her VPS, as a zip holding a draft
  `data/` of its own: the blog stops, everything but `data/` is replaced, her posts stay as they
  were, and `docker compose up -d` runs there again →
  `docker_folder_takes_a_new_version_as_a_zip_and_keeps_its_data.md`, `docker_folder_takes_a_new_version_as_a_zip_and_keeps_its_data.test.js`
- Hugo's agent, fenced in his shop's folder on his server, opens the coding boxes he opens: he ticks
  `~/ai-box/bin/run` for its token, the form says the server is ready, and the same line in its terminal
  opens a box on the shop alone, with a Claude sign-in apart from his own; one on his keys is refused in
  words, and the box ends with the terminal →
  `fenced_agent_opens_a_coding_box_on_its_project.md`, `fenced_agent_opens_a_coding_box_on_its_project.test.js`
- Ida's VPS is nearly full: **Disk usage** names the file that fills it, a log among the
  folders, a click opens Files on it, and once she deleted it the tree says so, and Refresh has
  the room back →
  `nearly_full_disk_names_the_file_that_fills_it_and_leads_to_it.md`, `nearly_full_disk_names_the_file_that_fills_it_and_leads_to_it.test.js`
- Inga's coding agent sends her an app that draws pictures, on a video card where there is one: it goes
  up on her VPS, which has none, and on her desktop, which keeps its card closed, one press there opens
  it, the app draws on it from its next start, and with the card taken out it starts all the same →
  `drawing_app_uses_the_video_card_where_its_remote_has_one.md`, `drawing_app_uses_the_video_card_where_its_remote_has_one.test.js`
- Ivy adds Grafana from New service as an image on her VPS: Create writes it as a folder
  there, `compose.yaml`, `env` and `data/`, serviceman.json keeps only the folder, and her first
  visit runs `docker compose up -d` in it →
  `docker_image_from_the_form_is_kept_as_a_folder_on_its_remote.md`, `docker_image_from_the_form_is_kept_as_a_folder_on_its_remote.test.js`
- Jana finds the order of a customer on the phone in her shop's SQLite file, on her laptop, by a
  word: `berlin` typed into **Find** is looked for in every column, `berlin ann` leaves hers, and
  a condition typed in the same box is still one →
  `order_is_found_in_an_apps_file_by_a_word_of_it.md`, `order_is_found_in_an_apps_file_by_a_word_of_it.test.js`
- Juno picks Pull for her wiki, a docker folder on her VPS whose tag was pushed
  over: `docker compose pull` runs there, the wiki is made again from the new image with
  `docker compose up -d`, and a pull that brings nothing newer stops nothing →
  `docker_folder_pulls_its_images_again_and_runs_the_new_one.md`, `docker_folder_pulls_its_images_again_and_runs_the_new_one.test.js`
- Kira picks her MySQL database in the Data tab of her shop, a docker folder on her VPS: the
  database goes into a block of the shop's `env`, her own lines kept, a `compose.override.yaml`
  puts the shop on the databases' network, and `docker compose up -d` makes it from them; a
  folder with an override of its own refuses the pick →
  `docker_folder_takes_a_picked_database_into_its_env.md`, `docker_folder_takes_a_picked_database_into_its_env.test.js`
- Kurt's coding agent called its first try of an app for his runs `test1`, and he kept it: one line gives
  it the name `runs`, it opens there with every run in it, the agent's next try goes up as `test1` at
  once, and a name another app has is refused in words →
  `app_of_a_coding_agent_takes_a_better_name_and_its_old_one_is_free_again.md`, `app_of_a_coding_agent_takes_a_better_name_and_its_old_one_is_free_again.test.js`
- Lena removes the database she made to try something: it goes with its user, the MySQL it was in
  stays up, her shop goes on with its own beside it, and the app that still picks the one gone
  says so at its start →
  `one_database_of_a_server_is_removed_and_the_others_stay.md`, `one_database_of_a_server_is_removed_and_the_others_stay.test.js`
- Leo opens Tokens for the first time and presses the book beside its name: Documentation opens
  on that topic, what a token is, a picture and the steps to make one, and every other section
  has its own; all of it comes from the serviceman he runs, with nothing fetched from anywhere →
  `book_beside_a_section_opens_its_topic_in_documentation.md`, `book_beside_a_section_opens_its_topic_in_documentation.test.js`
- Mia reads what her coding agent did in the night with the token she gave it: its page has every
  use, in words and as it was asked, what was refused with the reason, and it is all still there
  once the token is revoked, on the page and in files `zcat` reads →
  `token_tells_what_an_agent_did_with_it_even_once_revoked.md`, `token_tells_what_an_agent_did_with_it_even_once_revoked.test.js`
- Milo's coding agent puts his app of open issues on a second remote: it has the tracker's address and
  his token from the first, with nothing typed again, takes his next token over the same way, no answer
  and no log line has either, and another agent of his that asks for them is refused →
  `app_of_a_coding_agent_opens_on_a_second_remote_with_the_address_and_token_of_the_first.md`, `app_of_a_coding_agent_opens_on_a_second_remote_with_the_address_and_token_of_the_first.test.js`
- Ned asks on a forum why a game runs on the slow video card of his notebook: **Copy** on
  the notebook's page gives him all its hardware as text, its second card named and asleep, with no serial
  number in it, and it is still there to copy once the notebook is closed →
  `notebooks_hardware_is_copied_to_ask_about_it_elsewhere.md`, `notebooks_hardware_is_copied_to_ask_about_it_elsewhere.test.js`
- Nils sees what his coding agent did in a terminal of his VPS in the night: every line it entered
  is in its token's history, a password typed at a prompt that hides it only as so many
  characters, and a press on a line plays the terminal from there; a file `asciinema` plays and
  one `grep` reads have the same →
  `terminal_of_an_agent_is_played_the_next_morning.md`, `terminal_of_an_agent_is_played_the_next_morning.test.js`
- Nora pastes the address of her public repository of games into **GitHub** on Services: it is
  an app at `games.localhost`, opened on a list of the games, each a page served as it is there;
  a week later **Update** on its card brings the one she pushed since →
  `github_repository_of_games_is_an_app_by_its_address.md`, `github_repository_of_games_is_an_app_by_its_address.test.js`
- Olga copies her films and her photos from an old server to a new one with **Copy…** in
  Files: the two servers' agents carry the bytes between them, straight, both folders arrive
  whole, and serviceman, on her laptop, reads next to nothing of them →
  `folders_copied_between_two_servers_go_straight_from_one_to_the_other.md`, `folders_copied_between_two_servers_go_straight_from_one_to_the_other.test.js`
- Oren copies the folder of his trip to his server once more: the page says 2 of its 12 files are
  there already and that the plan, mended there since, is newer; **Skip existing** brings the
  new photos and leaves the plan as he mended it →
  `folder_copied_again_leaves_what_was_mended_there.md`, `folder_copied_again_leaves_what_was_mended_there.test.js`
- Otto lets his coding agent work on his home server without showing it his taxes: its token's
  **Terminals** are **Sandboxed** in `~/notes`, the form says at once that the server is ready for it, the
  agent's terminal has its notes and the programs of the server and no other file or process of it, and
  in the morning it is in the server's list, marked, and every line of it in the token's history →
  `agent_has_a_terminal_that_sees_its_own_folder_alone.md`, `agent_has_a_terminal_that_sees_its_own_folder_alone.test.js`
- Paul's coding agent sends him a new app and says in its line that it goes beside his diary: by the
  time the line is answered the app is on the board his laptop has the diary on, and opens there; he
  takes it off by hand, and its next version leaves it off →
  `new_app_of_an_agent_is_on_the_laptops_board_by_itself.md`, `new_app_of_an_agent_is_on_the_laptops_board_by_itself.test.js`
- Petra takes the app of her garden off her VPS for the winter, and in March her coding agent puts it
  back by the line that made it: it opens with all she wrote last year, a version that does not start
  costs her none of it, and another agent is not given the folder →
  `app_of_a_coding_agent_taken_off_a_remote_is_put_back_with_its_data.md`, `app_of_a_coding_agent_taken_off_a_remote_is_put_back_with_its_data.test.js`
- Pia copies the photos of her holiday to her server without knowing how its folders are called:
  **Copy…** shows them under the field, a press goes into one and Enter finishes a name begun,
  a name with a slip in it is said not to be there, and the photos land beside those of the other
  years →
  `folder_of_a_copy_is_picked_on_the_remote_it_goes_to.md`, `folder_of_a_copy_is_picked_on_the_remote_it_goes_to.test.js`
- Quinn gives her sister a file browser over the photos her server keeps, without knowing by heart
  what the folder is called: she goes to it by the folders under the field, one that is a file is
  said to be one, **Use** takes the photos, and the app opens on them and on nothing beside them →
  `file_browser_opens_a_folder_picked_from_a_list.md`, `file_browser_opens_a_folder_picked_from_a_list.test.js`
- Rita's coding agent sends her a small app, a list of plants to water, with one `curl -T` line and a
  token kept to the apps it makes: its first try says what broke in the program's own words and leaves
  nothing, the next is up at a link on her VPS, and the day after the same line brings the next version
  with what the app wrote down kept →
  `coding_agents_app_goes_up_at_a_link_and_takes_its_next_version_by_the_same_line.md`, `coding_agents_app_goes_up_at_a_link_and_takes_its_next_version_by_the_same_line.test.js`
- Rosa moves her notes app from the laptop to her VPS: it stops here, its folder goes with every
  note and mode, it starts there at the same address, and what the laptop had stays until she
  deletes it from the app's page →
  `app_moves_from_the_laptop_to_a_vps_with_its_files.md`, `app_moves_from_the_laptop_to_a_vps_with_its_files.test.js`
- Sol copies his films to a VPS that has room for some of them: nothing goes until he answers, and
  one press brings those that fit, whole, and says how many did not →
  `copy_that_does_not_fit_asks_and_brings_what_fits.md`, `copy_that_does_not_fit_asks_and_brings_what_fits.test.js`
- Tess opens the **Logs** of her choir's page, a folder of files with no program behind it, to see
  who came: each visit is a line, one with an amber edge is a link of hers that leads nowhere, with
  the page it is on, and with serviceman restarted they are all still there →
  `page_of_files_says_who_came_and_which_link_leads_nowhere.md`, `page_of_files_says_who_came_and_which_link_leads_nowhere.test.js`
- Theo waits a moment for his plants app in the morning and asks its page what it did: **Uptime** has a row a day, and pointed at, a band says when it ran and that it slept `idle for 4s`,
  the next that it was stopped by hand; with serviceman restarted it is all still there, from the
  log a `grep` reads →
  `sleeping_app_says_when_it_slept_and_what_put_it_to_sleep.md`, `sleeping_app_says_when_it_slept_and_what_put_it_to_sleep.test.js`
- Uma reads the README of a shop somebody else left on her VPS in **Files**: it is drawn, its plan and
  its links lead to what is beside it there, the text of it is a press away, and a counter and a
  script in it do nothing →
  `readme_on_a_server_is_read_without_leaving_the_page.md`, `readme_on_a_server_is_read_without_leaving_the_page.test.js`
- Vera sends the next version of the family's shopping list, an app folder on her VPS, and it ends
  the moment it is started there: the list answers as it did, with every line in it, her script is
  told why in the program's own words, and the version put right goes in →
  `new_version_that_does_not_start_leaves_the_app_as_it_was.md`, `new_version_that_does_not_start_leaves_the_app_as_it_was.test.js`
- Wes opens **Tokens** for the first time to let his coding agent put its app on his VPS: one press,
  **Create** in the line **Apps**, and a tick beside the remote, and the agent puts up its own app there,
  updates it and removes it, while his diary and his laptop are refused to it, as the line said →
  `agent_is_given_one_remote_for_its_apps_with_one_press.md`, `agent_is_given_one_remote_for_its_apps_with_one_press.test.js`
- Xenia pushes the next version of her chess club's app to its private repository on GitHub, and its
  page says so: nothing changes for the club until she presses **Update**, every score is there after
  it, and a commit that does not build leaves the version before running, and says why →
  `app_takes_its_next_version_from_a_private_repository_with_a_press.md`, `app_takes_its_next_version_from_a_private_repository_with_a_press.test.js`
- Yara's coding agent sends her an app that lists the open issues of her tracker, and the tracker's
  address and her token go with it in a header: the first page that opens has her issues on it, the
  next version is sent without them and has them too, a new token goes in by a call of its own, and no
  answer, log line or config has either →
  `coding_agents_app_has_its_address_and_token_from_its_first_start.md`, `coding_agents_app_has_its_address_and_token_from_its_first_start.test.js`
- Zoe's coding agent sends her an app that shows an emulated phone and asks for `/dev/kvm`: the VPS
  that has none refuses it before anything goes there, the one that keeps it closed says its page opens
  it, one press there does, and the same line puts the app up with it, while the app beside it that
  asked for nothing has none →
  `phone_emulator_gets_the_virtualization_of_a_vps.md`, `phone_emulator_gets_the_virtualization_of_a_vps.test.js`
