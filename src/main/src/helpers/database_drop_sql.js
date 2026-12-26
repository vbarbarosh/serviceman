// The SQL that drops a database and the user serviceman made for it, run as the server's root.
// The name is quoted: one made by hand in the server may be of any letters. `user` is null for
// one with no user of serviceman's, whose users are not known. PostgreSQL ends the connections
// the database has, and keeps a role that something in another database is given to, by hand.
// MongoDB keeps a database's users apart from its data, and a database with users alone would
// still be listed: every user made in it goes.
function database_drop_sql(engine, database, user)
{
    const lines = [];
    if (engine === 'mongodb') {
        const found = `db.getSiblingDB(${JSON.stringify(database)})`;
        lines.push(`${found}.dropAllUsers();`, `${found}.dropDatabase();`);
    }
    else if (engine === 'postgresql') {
        lines.push(`DROP DATABASE IF EXISTS "${database.replaceAll('"', '""')}" WITH (FORCE);`);
        if (user !== null) {
            lines.push(`DO $$ BEGIN DROP ROLE IF EXISTS "${user}"; EXCEPTION WHEN dependent_objects_still_exist THEN NULL; END $$;`);
        }
    }
    else {
        lines.push(`DROP DATABASE IF EXISTS \`${database.replaceAll('`', '``')}\`;`);
        if (user !== null) {
            lines.push(`DROP USER IF EXISTS '${user}'@'%';`);
        }
    }
    return `${lines.join('\n')}\n`;
}

module.exports = database_drop_sql;
