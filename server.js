const path = require("path");
const express = require("express");
const cors = require("cors");
const { createClient } = require("@supabase/supabase-js");
const { Pool } = require("pg");
require("dotenv").config();

const app = express();
const port = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());
app.use(express.static(__dirname));

const hasSupabase = Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_KEY);
const supabase = hasSupabase
    ? createClient(process.env.SUPABASE_URL, process.env.SUPABASE_KEY)
    : null;
const pool = process.env.DATABASE_URL
    ? new Pool({
        connectionString: process.env.DATABASE_URL,
        ssl: { rejectUnauthorized: false }
    })
    : null;

const fallbackEvents = [
    {
        id: 1,
        name: "CodeFest 2026",
        dept: "CSE",
        date: "2026-05-20",
        time: "10:00",
        venue: "Innovation Lab",
        category: "Technical",
        mode: "Team",
        maxTeamSize: 4,
        participants: 180,
        internal: 142,
        external: 38
    },
    {
        id: 2,
        name: "Cultural Night",
        dept: "Cultural",
        date: "2026-04-12",
        time: "18:00",
        venue: "Open Auditorium",
        category: "Cultural",
        mode: "Team",
        maxTeamSize: 8,
        participants: 320,
        internal: 260,
        external: 60
    }
];

function toClientEvent(row) {
    return {
        id: row.id || row.event_id,
        name: row.name || row.event_name,
        dept: row.dept || row.department || "General",
        date: row.date || row.start_date || row.event_date,
        time: row.time || "",
        venue: row.venue || "To be announced",
        category: row.category || "General",
        mode: row.mode || row.event_type || "Solo",
        maxTeamSize: row.maxTeamSize || row.max_team_size || 1,
        participants: row.participants || 0,
        internal: row.internal || 0,
        external: row.external || 0
    };
}

function toDatabaseEvent(event) {
    return {
        name: event.name,
        dept: event.dept,
        date: event.date,
        time: event.time,
        venue: event.venue,
        category: event.category,
        mode: event.mode,
        max_team_size: event.maxTeamSize || event.max_team_size || 1,
        participants: event.participants || 0,
        internal: event.internal || 0,
        external: event.external || 0
    };
}

async function getEventsFromDatabase() {
    if (!pool) return null;

    const { rows } = await pool.query(`
        with normalized_events as (
            select
                e.event_id::text as id,
                e.event_name as name,
                coalesce(d.department_name, 'General') as dept,
                e.event_date::date::text as date,
                to_char(e.event_date, 'HH24:MI') as time,
                coalesce(e.venue, 'To be announced') as venue,
                coalesce(c.category_name, 'General') as category,
                coalesce(e.event_type, 'Solo') as mode,
                1 as max_team_size,
                count(ep.participant_id)::int as participants,
                count(ep.participant_id) filter (where lower(p.participant_type) = 'internal')::int as internal,
                count(ep.participant_id) filter (where lower(p.participant_type) = 'external')::int as external
            from event e
            left join department d on d.department_id = e.department_id
            left join category c on c.category_id = e.category_id
            left join event_participant ep on ep.event_id = e.event_id
            left join participant p on p.participant_id = ep.participant_id
            group by
                e.event_id,
                e.event_name,
                d.department_name,
                e.event_date,
                e.venue,
                c.category_name,
                e.event_type
        ),
        simple_events as (
            select
                ('simple-' || ev.event_id)::text as id,
                ev.name,
                'General' as dept,
                ev.start_date::text as date,
                '' as time,
                coalesce(ev.description, 'To be announced') as venue,
                coalesce(ev.category, 'General') as category,
                coalesce(ev.status, 'Solo') as mode,
                1 as max_team_size,
                0 as participants,
                0 as internal,
                0 as external
            from events ev
            where not exists (
                select 1
                from event e
                where lower(e.event_name) = lower(ev.name)
            )
        )
        select * from normalized_events
        union all
        select * from simple_events
        order by date asc nulls last, name asc
    `);

    return rows.map(toClientEvent);
}

async function createEventInDatabase(event) {
    if (!pool) return null;

    const { rows } = await pool.query(
        `
            insert into events (name, description, start_date, end_date, status, category)
            values
                ($1, $2, $3, $3, $4, $5)
            returning
                ('simple-' || event_id)::text as id,
                name,
                'General' as dept,
                start_date::text as date,
                '' as time,
                coalesce(description, 'To be announced') as venue,
                coalesce(category, 'General') as category,
                coalesce(status, 'Solo') as mode,
                1 as max_team_size,
                0 as participants,
                0 as internal,
                0 as external
        `,
        [
            event.name,
            `${event.dept || "General"} - ${event.venue || "To be announced"}`,
            event.date,
            event.status || "Upcoming",
            event.category || "General"
        ]
    );

    return toClientEvent(rows[0]);
}

app.post("/api/auth/login", (req, res) => {
    const { rollNo, password, role } = req.body;
    const isValid = Boolean(rollNo && password === String(rollNo).slice(-4));
    res.json({ success: isValid, role: isValid ? role : null });
});

app.get("/api/events", async (_req, res) => {
    try {
        const databaseEvents = await getEventsFromDatabase();
        if (databaseEvents) {
            res.json(databaseEvents);
            return;
        }

        if (!supabase) {
            res.json(fallbackEvents);
            return;
        }

        const { data, error } = await supabase
            .from("events")
            .select("*")
            .order("date", { ascending: true });

        if (error) {
            res.status(500).json({ error: error.message });
            return;
        }

        res.json(data.map(toClientEvent));
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.post("/api/events/create", async (req, res) => {
    const event = req.body;

    try {
        const databaseEvent = await createEventInDatabase(event);
        if (databaseEvent) {
            res.status(201).json(databaseEvent);
            return;
        }

        if (!supabase) {
            res.status(201).json({ ...event, savedTo: "local-demo" });
            return;
        }

        const { data, error } = await supabase
            .from("events")
            .insert([toDatabaseEvent(event)])
            .select()
            .single();

        if (error) {
            res.status(500).json({ error: error.message });
            return;
        }

        res.status(201).json(toClientEvent(data));
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.get("*", (_req, res) => {
    res.sendFile(path.join(__dirname, "index.html"));
});

app.listen(port, () => {
    console.log(`College Event Portal running at http://localhost:${port}`);
});
