'use strict';

/**
 * Ordered list of migrations. Never edit an applied migration — append a new one.
 * All timestamps are stored as INTEGER epoch milliseconds.
 */
module.exports = [
  {
    version: 1,
    name: 'initial_schema',
    sql: `
      CREATE TABLE users (
        id TEXT PRIMARY KEY,
        username TEXT NOT NULL,
        global_name TEXT,
        avatar TEXT,
        created_at INTEGER NOT NULL,
        last_login_at INTEGER
      );

      CREATE TABLE sessions (
        sid TEXT PRIMARY KEY,
        sess TEXT NOT NULL,
        expires INTEGER NOT NULL
      );
      CREATE INDEX idx_sessions_expires ON sessions(expires);

      CREATE TABLE guilds (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        icon TEXT,
        owner_id TEXT,
        member_count INTEGER DEFAULT 0,
        joined_at INTEGER,
        left_at INTEGER,
        active INTEGER NOT NULL DEFAULT 1
      );

      CREATE TABLE guild_settings (
        guild_id TEXT NOT NULL,
        module TEXT NOT NULL,
        data TEXT NOT NULL,
        updated_at INTEGER NOT NULL,
        updated_by TEXT,
        PRIMARY KEY (guild_id, module)
      );

      CREATE TABLE dashboard_permissions (
        guild_id TEXT NOT NULL,
        role_id TEXT NOT NULL,
        modules TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        PRIMARY KEY (guild_id, role_id)
      );

      CREATE TABLE ticket_panels (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        guild_id TEXT NOT NULL,
        name TEXT NOT NULL,
        channel_id TEXT,
        message_id TEXT,
        style TEXT NOT NULL DEFAULT 'buttons',
        placeholder TEXT,
        message TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );
      CREATE INDEX idx_ticket_panels_guild ON ticket_panels(guild_id);

      CREATE TABLE ticket_categories (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        guild_id TEXT NOT NULL,
        panel_id INTEGER NOT NULL REFERENCES ticket_panels(id) ON DELETE CASCADE,
        name TEXT NOT NULL,
        description TEXT,
        emoji TEXT,
        button_style TEXT NOT NULL DEFAULT 'Primary',
        parent_id TEXT,
        support_roles TEXT NOT NULL DEFAULT '[]',
        welcome TEXT NOT NULL,
        questions TEXT NOT NULL DEFAULT '[]',
        naming TEXT NOT NULL DEFAULT 'ticket-{number}',
        position INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL
      );
      CREATE INDEX idx_ticket_categories_panel ON ticket_categories(panel_id);

      CREATE TABLE tickets (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        guild_id TEXT NOT NULL,
        number INTEGER NOT NULL,
        channel_id TEXT,
        category_id INTEGER,
        category_name TEXT,
        panel_id INTEGER,
        opener_id TEXT NOT NULL,
        opener_tag TEXT,
        claimed_by TEXT,
        status TEXT NOT NULL DEFAULT 'open',
        opened_at INTEGER NOT NULL,
        closed_at INTEGER,
        closed_by TEXT,
        close_reason TEXT,
        rating INTEGER,
        rating_comment TEXT,
        transcript_file TEXT,
        answers TEXT NOT NULL DEFAULT '[]',
        members TEXT NOT NULL DEFAULT '[]',
        message_count INTEGER DEFAULT 0,
        UNIQUE (guild_id, number)
      );
      CREATE INDEX idx_tickets_guild_status ON tickets(guild_id, status);
      CREATE INDEX idx_tickets_channel ON tickets(channel_id);

      CREATE TABLE registration_questions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        guild_id TEXT NOT NULL,
        label TEXT NOT NULL,
        placeholder TEXT,
        style TEXT NOT NULL DEFAULT 'short',
        required INTEGER NOT NULL DEFAULT 1,
        min_length INTEGER DEFAULT 0,
        max_length INTEGER DEFAULT 400,
        position INTEGER NOT NULL DEFAULT 0
      );
      CREATE INDEX idx_regq_guild ON registration_questions(guild_id);

      CREATE TABLE registrations (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        guild_id TEXT NOT NULL,
        user_id TEXT NOT NULL,
        user_tag TEXT,
        answers TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'pending',
        approvals TEXT NOT NULL DEFAULT '[]',
        reviewer_id TEXT,
        reviewer_tag TEXT,
        reason TEXT,
        review_channel_id TEXT,
        review_message_id TEXT,
        created_at INTEGER NOT NULL,
        reviewed_at INTEGER
      );
      CREATE INDEX idx_registrations_guild ON registrations(guild_id, status);
      CREATE INDEX idx_registrations_user ON registrations(guild_id, user_id);

      CREATE TABLE mod_cases (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        guild_id TEXT NOT NULL,
        case_number INTEGER NOT NULL,
        action TEXT NOT NULL,
        user_id TEXT NOT NULL,
        user_tag TEXT,
        moderator_id TEXT,
        moderator_tag TEXT,
        reason TEXT,
        duration INTEGER,
        source TEXT NOT NULL DEFAULT 'command',
        created_at INTEGER NOT NULL,
        UNIQUE (guild_id, case_number)
      );
      CREATE INDEX idx_mod_cases_user ON mod_cases(guild_id, user_id);

      CREATE TABLE warnings (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        guild_id TEXT NOT NULL,
        user_id TEXT NOT NULL,
        moderator_id TEXT,
        reason TEXT,
        case_id INTEGER,
        active INTEGER NOT NULL DEFAULT 1,
        created_at INTEGER NOT NULL,
        removed_by TEXT,
        removed_at INTEGER
      );
      CREATE INDEX idx_warnings_user ON warnings(guild_id, user_id, active);

      CREATE TABLE event_logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        guild_id TEXT NOT NULL,
        type TEXT NOT NULL,
        actor_id TEXT,
        target_id TEXT,
        summary TEXT,
        data TEXT,
        created_at INTEGER NOT NULL
      );
      CREATE INDEX idx_event_logs_guild ON event_logs(guild_id, created_at);
      CREATE INDEX idx_event_logs_type ON event_logs(guild_id, type, created_at);

      CREATE TABLE sent_messages (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        guild_id TEXT NOT NULL,
        channel_id TEXT NOT NULL,
        message_id TEXT NOT NULL,
        payload TEXT NOT NULL,
        source TEXT NOT NULL DEFAULT 'message',
        author_id TEXT,
        created_at INTEGER NOT NULL,
        updated_at INTEGER
      );
      CREATE INDEX idx_sent_messages_guild ON sent_messages(guild_id, created_at);
      CREATE UNIQUE INDEX idx_sent_messages_msg ON sent_messages(message_id);

      CREATE TABLE embed_templates (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        guild_id TEXT NOT NULL,
        name TEXT NOT NULL,
        payload TEXT NOT NULL,
        created_by TEXT,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        UNIQUE (guild_id, name)
      );

      CREATE TABLE announcements (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        guild_id TEXT NOT NULL,
        title TEXT NOT NULL,
        channel_ids TEXT NOT NULL,
        payload TEXT NOT NULL,
        mention TEXT,
        status TEXT NOT NULL,
        scheduled_for INTEGER,
        author_id TEXT,
        results TEXT,
        created_at INTEGER NOT NULL,
        sent_at INTEGER
      );
      CREATE INDEX idx_announcements_guild ON announcements(guild_id, created_at);

      CREATE TABLE scheduled_messages (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        guild_id TEXT NOT NULL,
        kind TEXT NOT NULL DEFAULT 'message',
        channel_ids TEXT NOT NULL,
        payload TEXT NOT NULL,
        mention TEXT,
        run_at INTEGER NOT NULL,
        repeat_minutes INTEGER NOT NULL DEFAULT 0,
        status TEXT NOT NULL DEFAULT 'pending',
        run_count INTEGER NOT NULL DEFAULT 0,
        last_run_at INTEGER,
        last_error TEXT,
        announcement_id INTEGER,
        created_by TEXT,
        created_at INTEGER NOT NULL
      );
      CREATE INDEX idx_scheduled_due ON scheduled_messages(status, run_at);

      CREATE TABLE suggestions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        guild_id TEXT NOT NULL,
        number INTEGER NOT NULL,
        user_id TEXT NOT NULL,
        user_tag TEXT,
        title TEXT NOT NULL,
        content TEXT NOT NULL,
        anonymous INTEGER NOT NULL DEFAULT 0,
        channel_id TEXT,
        message_id TEXT,
        status TEXT NOT NULL DEFAULT 'pending',
        upvotes INTEGER NOT NULL DEFAULT 0,
        downvotes INTEGER NOT NULL DEFAULT 0,
        decided_by TEXT,
        decided_tag TEXT,
        decision_reason TEXT,
        created_at INTEGER NOT NULL,
        decided_at INTEGER,
        UNIQUE (guild_id, number)
      );

      CREATE TABLE suggestion_votes (
        suggestion_id INTEGER NOT NULL REFERENCES suggestions(id) ON DELETE CASCADE,
        user_id TEXT NOT NULL,
        vote INTEGER NOT NULL,
        PRIMARY KEY (suggestion_id, user_id)
      );

      CREATE TABLE role_panels (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        guild_id TEXT NOT NULL,
        name TEXT NOT NULL,
        channel_id TEXT,
        message_id TEXT,
        type TEXT NOT NULL DEFAULT 'buttons',
        mode TEXT NOT NULL DEFAULT 'toggle',
        message TEXT NOT NULL,
        roles TEXT NOT NULL DEFAULT '[]',
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );
      CREATE INDEX idx_role_panels_message ON role_panels(message_id);

      CREATE TABLE temp_roles (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        guild_id TEXT NOT NULL,
        user_id TEXT NOT NULL,
        user_tag TEXT,
        role_id TEXT NOT NULL,
        expires_at INTEGER NOT NULL,
        assigned_by TEXT,
        active INTEGER NOT NULL DEFAULT 1,
        created_at INTEGER NOT NULL
      );
      CREATE INDEX idx_temp_roles_due ON temp_roles(active, expires_at);

      CREATE TABLE audit_log (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        guild_id TEXT,
        user_id TEXT,
        user_tag TEXT,
        action TEXT NOT NULL,
        module TEXT,
        key TEXT,
        old_value TEXT,
        new_value TEXT,
        ip TEXT,
        created_at INTEGER NOT NULL
      );
      CREATE INDEX idx_audit_guild ON audit_log(guild_id, created_at);

      CREATE TABLE security_log (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        type TEXT NOT NULL,
        user_id TEXT,
        ip TEXT,
        user_agent TEXT,
        details TEXT,
        created_at INTEGER NOT NULL
      );
      CREATE INDEX idx_security_created ON security_log(created_at);

      CREATE TABLE stats_daily (
        guild_id TEXT NOT NULL,
        date TEXT NOT NULL,
        messages INTEGER NOT NULL DEFAULT 0,
        joins INTEGER NOT NULL DEFAULT 0,
        leaves INTEGER NOT NULL DEFAULT 0,
        commands INTEGER NOT NULL DEFAULT 0,
        tickets_opened INTEGER NOT NULL DEFAULT 0,
        tickets_closed INTEGER NOT NULL DEFAULT 0,
        registrations INTEGER NOT NULL DEFAULT 0,
        mod_actions INTEGER NOT NULL DEFAULT 0,
        suggestions INTEGER NOT NULL DEFAULT 0,
        PRIMARY KEY (guild_id, date)
      );
    `,
  },
  {
    version: 2,
    name: 'forms',
    sql: `
      CREATE TABLE forms (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        guild_id TEXT NOT NULL,
        name TEXT NOT NULL,
        channel_id TEXT,
        message_id TEXT,
        message TEXT NOT NULL,
        button TEXT NOT NULL,
        modal_title TEXT,
        questions TEXT NOT NULL DEFAULT '[]',
        mode TEXT NOT NULL DEFAULT 'notify',
        review_channel_id TEXT,
        reviewer_roles TEXT NOT NULL DEFAULT '[]',
        mention_reviewers INTEGER NOT NULL DEFAULT 1,
        approved_roles TEXT NOT NULL DEFAULT '[]',
        removed_roles TEXT NOT NULL DEFAULT '[]',
        dm_result INTEGER NOT NULL DEFAULT 1,
        cooldown_minutes INTEGER NOT NULL DEFAULT 0,
        enabled INTEGER NOT NULL DEFAULT 1,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );
      CREATE INDEX idx_forms_guild ON forms(guild_id);

      CREATE TABLE form_responses (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        form_id INTEGER NOT NULL,
        form_name TEXT NOT NULL,
        guild_id TEXT NOT NULL,
        user_id TEXT NOT NULL,
        user_tag TEXT,
        answers TEXT NOT NULL,
        status TEXT NOT NULL,
        reviewer_id TEXT,
        reviewer_tag TEXT,
        reason TEXT,
        review_channel_id TEXT,
        review_message_id TEXT,
        created_at INTEGER NOT NULL,
        reviewed_at INTEGER
      );
      CREATE INDEX idx_form_responses_guild ON form_responses(guild_id, status);
      CREATE INDEX idx_form_responses_user ON form_responses(form_id, user_id);
    `,
  },
  {
    version: 3,
    name: 'absences',
    sql: `
      ALTER TABLE forms ADD COLUMN absence TEXT NOT NULL DEFAULT '{}';
      ALTER TABLE form_responses ADD COLUMN meta TEXT NOT NULL DEFAULT '{}';

      CREATE TABLE absences (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        guild_id TEXT NOT NULL,
        user_id TEXT NOT NULL,
        user_tag TEXT,
        form_id INTEGER,
        form_name TEXT,
        response_id INTEGER,
        role_id TEXT NOT NULL,
        starts_at INTEGER NOT NULL,
        ends_at INTEGER NOT NULL,
        reason TEXT,
        return_message TEXT,
        status TEXT NOT NULL DEFAULT 'scheduled',
        created_at INTEGER NOT NULL,
        started_at INTEGER,
        ended_at INTEGER,
        ended_by TEXT
      );
      CREATE INDEX idx_absences_guild ON absences(guild_id, status);
      CREATE INDEX idx_absences_due ON absences(status, starts_at, ends_at);
      CREATE INDEX idx_absences_user ON absences(guild_id, user_id, status);
    `,
  },
  {
    version: 4,
    name: 'set',
    sql: `
      ALTER TABLE forms ADD COLUMN kind TEXT NOT NULL DEFAULT 'form';
      ALTER TABLE forms ADD COLUMN setup TEXT NOT NULL DEFAULT '{}';
      ALTER TABLE form_responses ADD COLUMN kind TEXT NOT NULL DEFAULT 'form';
      CREATE INDEX idx_form_responses_kind ON form_responses(guild_id, kind, status);
    `,
  },
  {
    version: 5,
    name: 'auto_messages',
    sql: `
      CREATE TABLE auto_messages (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        guild_id TEXT NOT NULL,
        name TEXT NOT NULL,
        channel_ids TEXT NOT NULL DEFAULT '[]',
        payload TEXT NOT NULL DEFAULT '{}',
        mention TEXT,
        schedule TEXT NOT NULL DEFAULT '{}',
        delete_previous INTEGER NOT NULL DEFAULT 0,
        enabled INTEGER NOT NULL DEFAULT 1,
        next_run_at INTEGER,
        last_run_at INTEGER,
        last_error TEXT,
        last_messages TEXT NOT NULL DEFAULT '{}',
        run_count INTEGER NOT NULL DEFAULT 0,
        created_by TEXT,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );
      CREATE INDEX idx_auto_messages_guild ON auto_messages(guild_id);
      CREATE INDEX idx_auto_messages_due ON auto_messages(enabled, next_run_at);
    `,
  },
  {
    version: 6,
    name: 'ai',
    sql: `
      CREATE TABLE ai_usage (
        guild_id TEXT NOT NULL,
        day TEXT NOT NULL,
        requests INTEGER NOT NULL DEFAULT 0,
        input_tokens INTEGER NOT NULL DEFAULT 0,
        output_tokens INTEGER NOT NULL DEFAULT 0,
        PRIMARY KEY (guild_id, day)
      );
      CREATE TABLE ai_events (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        guild_id TEXT NOT NULL,
        kind TEXT NOT NULL,
        user_id TEXT,
        channel_id TEXT,
        message_id TEXT,
        severity TEXT,
        summary TEXT,
        created_at INTEGER NOT NULL
      );
      CREATE INDEX idx_ai_events_guild ON ai_events(guild_id, created_at);
    `,
  },
  {
    version: 7,
    name: 'bots_and_clients',
    sql: `
      CREATE TABLE bots (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        app_id TEXT NOT NULL UNIQUE,
        name TEXT NOT NULL,
        avatar TEXT,
        token TEXT NOT NULL,
        enabled INTEGER NOT NULL DEFAULT 1,
        last_error TEXT,
        note TEXT,
        created_by TEXT,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );
      CREATE TABLE client_accounts (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        username TEXT NOT NULL UNIQUE COLLATE NOCASE,
        password_hash TEXT NOT NULL,
        display_name TEXT,
        bot_id TEXT,
        plan TEXT,
        expires_at INTEGER,
        notice TEXT,
        support TEXT,
        enabled INTEGER NOT NULL DEFAULT 1,
        last_login_at INTEGER,
        failed_logins INTEGER NOT NULL DEFAULT 0,
        locked_until INTEGER,
        created_by TEXT,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );
    `,
  },
  {
    version: 8,
    name: 'protection',
    sql: `
      ALTER TABLE stats_daily ADD COLUMN automod INTEGER NOT NULL DEFAULT 0;
    `,
  },
  {
    version: 9,
    name: 'levels_and_giveaways',
    sql: `
      CREATE TABLE levels (
        guild_id TEXT NOT NULL,
        user_id TEXT NOT NULL,
        xp INTEGER NOT NULL DEFAULT 0,
        level INTEGER NOT NULL DEFAULT 0,
        messages INTEGER NOT NULL DEFAULT 0,
        voice_minutes INTEGER NOT NULL DEFAULT 0,
        last_message_xp_at INTEGER NOT NULL DEFAULT 0,
        updated_at INTEGER NOT NULL,
        PRIMARY KEY (guild_id, user_id)
      );
      CREATE INDEX idx_levels_rank ON levels(guild_id, xp DESC);
      CREATE TABLE voice_time (
        guild_id TEXT NOT NULL,
        user_id TEXT NOT NULL,
        day TEXT NOT NULL,
        minutes INTEGER NOT NULL DEFAULT 0,
        PRIMARY KEY (guild_id, user_id, day)
      );
      CREATE INDEX idx_voice_time_day ON voice_time(guild_id, day);
      ALTER TABLE stats_daily ADD COLUMN voice_minutes INTEGER NOT NULL DEFAULT 0;
      CREATE TABLE giveaways (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        guild_id TEXT NOT NULL,
        channel_id TEXT NOT NULL,
        message_id TEXT,
        prize TEXT NOT NULL,
        description TEXT,
        winners INTEGER NOT NULL DEFAULT 1,
        ends_at INTEGER NOT NULL,
        host_id TEXT,
        host_tag TEXT,
        required_roles TEXT NOT NULL DEFAULT '[]',
        min_level INTEGER NOT NULL DEFAULT 0,
        min_days INTEGER NOT NULL DEFAULT 0,
        status TEXT NOT NULL DEFAULT 'running',
        winner_ids TEXT NOT NULL DEFAULT '[]',
        created_at INTEGER NOT NULL,
        ended_at INTEGER
      );
      CREATE INDEX idx_giveaways_due ON giveaways(status, ends_at);
      CREATE TABLE giveaway_entries (
        giveaway_id INTEGER NOT NULL,
        user_id TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        PRIMARY KEY (giveaway_id, user_id)
      );
    `,
  },
  {
    version: 10,
    name: 'voice_and_invites',
    sql: `
      CREATE TABLE temp_voice (
        channel_id TEXT PRIMARY KEY,
        guild_id TEXT NOT NULL,
        owner_id TEXT NOT NULL,
        created_at INTEGER NOT NULL
      );
      CREATE TABLE invite_joins (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        guild_id TEXT NOT NULL,
        user_id TEXT NOT NULL,
        user_tag TEXT,
        inviter_id TEXT,
        inviter_tag TEXT,
        code TEXT,
        fake INTEGER NOT NULL DEFAULT 0,
        joined_at INTEGER NOT NULL,
        left_at INTEGER
      );
      CREATE INDEX idx_invite_joins_inviter ON invite_joins(guild_id, inviter_id);
      CREATE INDEX idx_invite_joins_user ON invite_joins(guild_id, user_id);
    `,
  },
  {
    version: 11,
    name: 'community_extras',
    sql: `
      CREATE TABLE custom_commands (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        guild_id TEXT NOT NULL,
        name TEXT NOT NULL,
        aliases TEXT NOT NULL DEFAULT '[]',
        trigger TEXT NOT NULL DEFAULT 'command',
        response TEXT NOT NULL,
        allowed_roles TEXT NOT NULL DEFAULT '[]',
        allowed_channels TEXT NOT NULL DEFAULT '[]',
        delete_trigger INTEGER NOT NULL DEFAULT 0,
        reply INTEGER NOT NULL DEFAULT 1,
        enabled INTEGER NOT NULL DEFAULT 1,
        uses INTEGER NOT NULL DEFAULT 0,
        created_by TEXT,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        UNIQUE (guild_id, name)
      );
      CREATE TABLE feeds (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        guild_id TEXT NOT NULL,
        platform TEXT NOT NULL,
        target TEXT NOT NULL,
        name TEXT,
        channel_id TEXT NOT NULL,
        mention_role TEXT,
        message TEXT NOT NULL DEFAULT '',
        enabled INTEGER NOT NULL DEFAULT 1,
        last_item TEXT,
        live INTEGER NOT NULL DEFAULT 0,
        last_check_at INTEGER,
        last_error TEXT,
        created_at INTEGER NOT NULL
      );
      CREATE INDEX idx_feeds_guild ON feeds(guild_id);
      CREATE TABLE starboard_posts (
        guild_id TEXT NOT NULL,
        message_id TEXT NOT NULL,
        channel_id TEXT NOT NULL,
        star_message_id TEXT,
        count INTEGER NOT NULL DEFAULT 0,
        PRIMARY KEY (guild_id, message_id)
      );
      CREATE TABLE birthdays (
        guild_id TEXT NOT NULL,
        user_id TEXT NOT NULL,
        month INTEGER NOT NULL,
        day INTEGER NOT NULL,
        year INTEGER,
        announced_year INTEGER,
        role_until INTEGER,
        PRIMARY KEY (guild_id, user_id)
      );
      CREATE TABLE reminders (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        guild_id TEXT NOT NULL,
        channel_id TEXT NOT NULL,
        user_id TEXT NOT NULL,
        text TEXT NOT NULL,
        due_at INTEGER NOT NULL,
        created_at INTEGER NOT NULL
      );
      CREATE INDEX idx_reminders_due ON reminders(due_at);
      CREATE TABLE economy (
        guild_id TEXT NOT NULL,
        user_id TEXT NOT NULL,
        balance INTEGER NOT NULL DEFAULT 0,
        last_daily INTEGER NOT NULL DEFAULT 0,
        last_work INTEGER NOT NULL DEFAULT 0,
        PRIMARY KEY (guild_id, user_id)
      );
      CREATE INDEX idx_economy_rank ON economy(guild_id, balance DESC);
      CREATE TABLE backups (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        guild_id TEXT NOT NULL,
        name TEXT NOT NULL,
        data TEXT NOT NULL,
        size INTEGER NOT NULL,
        created_by TEXT,
        created_at INTEGER NOT NULL
      );
      CREATE INDEX idx_backups_guild ON backups(guild_id);
    `,
  },
  {
    version: 12,
    name: 'whitelist_fivem',
    sql: `
      CREATE TABLE whitelist_responses (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        guild_id TEXT NOT NULL,
        user_id TEXT NOT NULL,
        user_tag TEXT,
        game_id TEXT,
        answers TEXT NOT NULL,
        score INTEGER,
        status TEXT NOT NULL,
        reviewer_id TEXT,
        reviewer_tag TEXT,
        reason TEXT,
        review_channel_id TEXT,
        review_message_id TEXT,
        created_at INTEGER NOT NULL,
        decided_at INTEGER
      );
      CREATE INDEX idx_wl_guild ON whitelist_responses(guild_id, created_at DESC);
      CREATE INDEX idx_wl_user ON whitelist_responses(guild_id, user_id, created_at DESC);
      CREATE TABLE fivem_servers (
        guild_id TEXT PRIMARY KEY,
        token TEXT NOT NULL UNIQUE,
        players INTEGER NOT NULL DEFAULT 0,
        max_players INTEGER NOT NULL DEFAULT 0,
        hostname TEXT,
        resource_version TEXT,
        last_seen INTEGER,
        created_at INTEGER NOT NULL
      );
      CREATE TABLE fivem_links (
        guild_id TEXT NOT NULL,
        discord_id TEXT NOT NULL,
        game_id TEXT NOT NULL,
        name TEXT,
        online INTEGER NOT NULL DEFAULT 0,
        first_seen INTEGER NOT NULL,
        last_seen INTEGER NOT NULL,
        PRIMARY KEY (guild_id, discord_id)
      );
      CREATE INDEX idx_fivem_links_game ON fivem_links(guild_id, game_id);
      CREATE TABLE fivem_actions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        guild_id TEXT NOT NULL,
        type TEXT NOT NULL,
        payload TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        done_at INTEGER
      );
      CREATE INDEX idx_fivem_actions_pending ON fivem_actions(guild_id, done_at);
    `,
  },
  {
    version: 13,
    name: 'client_modules_farm_actions',
    sql: `
      ALTER TABLE client_accounts ADD COLUMN modules TEXT;
      CREATE TABLE farm_channels (
        guild_id TEXT NOT NULL,
        user_id TEXT NOT NULL,
        channel_id TEXT NOT NULL,
        status_message_id TEXT,
        created_at INTEGER NOT NULL,
        PRIMARY KEY (guild_id, user_id)
      );
      CREATE TABLE farm_entries (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        guild_id TEXT NOT NULL,
        user_id TEXT NOT NULL,
        user_tag TEXT,
        item TEXT NOT NULL,
        quantity INTEGER NOT NULL,
        note TEXT,
        status TEXT NOT NULL,
        reviewer_id TEXT,
        reviewer_tag TEXT,
        channel_id TEXT,
        message_id TEXT,
        created_at INTEGER NOT NULL,
        decided_at INTEGER
      );
      CREATE INDEX idx_farm_guild ON farm_entries(guild_id, created_at DESC);
      CREATE INDEX idx_farm_user ON farm_entries(guild_id, user_id, created_at DESC);
      CREATE TABLE actions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        guild_id TEXT NOT NULL,
        name TEXT NOT NULL,
        size TEXT NOT NULL,
        creator_id TEXT NOT NULL,
        creator_tag TEXT,
        status TEXT NOT NULL,
        channel_id TEXT,
        message_id TEXT,
        ended_by TEXT,
        created_at INTEGER NOT NULL,
        ended_at INTEGER
      );
      CREATE INDEX idx_actions_guild ON actions(guild_id, created_at DESC);
      CREATE TABLE action_participants (
        action_id INTEGER NOT NULL,
        user_id TEXT NOT NULL,
        user_tag TEXT,
        joined_at INTEGER NOT NULL,
        PRIMARY KEY (action_id, user_id)
      );
      CREATE INDEX idx_action_part_user ON action_participants(user_id);
    `,
  },
  {
    version: 14,
    name: 'chest_sales_site',
    sql: `
      CREATE TABLE chest_items (
        guild_id TEXT NOT NULL,
        name_key TEXT NOT NULL,
        name TEXT NOT NULL,
        quantity INTEGER NOT NULL DEFAULT 0,
        updated_at INTEGER NOT NULL,
        PRIMARY KEY (guild_id, name_key)
      );
      CREATE TABLE chest_moves (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        guild_id TEXT NOT NULL,
        user_id TEXT,
        user_tag TEXT,
        type TEXT NOT NULL,
        item TEXT NOT NULL,
        quantity INTEGER NOT NULL,
        balance INTEGER NOT NULL,
        note TEXT,
        sale_id INTEGER,
        created_at INTEGER NOT NULL
      );
      CREATE INDEX idx_chest_moves_guild ON chest_moves(guild_id, created_at DESC);
      CREATE TABLE sales (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        guild_id TEXT NOT NULL,
        seller_id TEXT NOT NULL,
        seller_tag TEXT,
        buyer TEXT,
        item TEXT NOT NULL,
        quantity INTEGER NOT NULL,
        unit_price INTEGER NOT NULL DEFAULT 0,
        total INTEGER NOT NULL DEFAULT 0,
        commission INTEGER NOT NULL DEFAULT 0,
        note TEXT,
        status TEXT NOT NULL DEFAULT 'done',
        from_chest INTEGER NOT NULL DEFAULT 0,
        cancelled_by TEXT,
        cancelled_at INTEGER,
        channel_id TEXT,
        message_id TEXT,
        created_at INTEGER NOT NULL
      );
      CREATE INDEX idx_sales_guild ON sales(guild_id, created_at DESC);
      CREATE TABLE site_content (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL,
        updated_at INTEGER NOT NULL
      );
    `,
  },
  {
    version: 15,
    name: 'ticket_central_store',
    sql: `
      ALTER TABLE tickets ADD COLUMN kind TEXT NOT NULL DEFAULT 'ticket';
      ALTER TABLE tickets ADD COLUMN control_message_id TEXT;
      ALTER TABLE tickets ADD COLUMN staff_called_at INTEGER;
      CREATE TABLE store_orders (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        guild_id TEXT NOT NULL,
        user_id TEXT NOT NULL,
        user_tag TEXT,
        product TEXT NOT NULL,
        quantity INTEGER NOT NULL DEFAULT 1,
        unit_price REAL NOT NULL DEFAULT 0,
        total REAL NOT NULL DEFAULT 0,
        status TEXT NOT NULL DEFAULT 'pending',
        note TEXT,
        proof_url TEXT,
        ticket_id INTEGER,
        channel_id TEXT,
        message_id TEXT,
        handled_by TEXT,
        handled_tag TEXT,
        created_at INTEGER NOT NULL,
        paid_at INTEGER,
        delivered_at INTEGER,
        cancelled_at INTEGER
      );
      CREATE INDEX idx_store_orders_guild ON store_orders(guild_id, created_at DESC);
      CREATE INDEX idx_store_orders_ticket ON store_orders(ticket_id);
    `,
  },
  {
    version: 16,
    name: 'polls_events_teams_reviews',
    sql: `
      CREATE TABLE polls (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        guild_id TEXT NOT NULL,
        channel_id TEXT NOT NULL,
        message_id TEXT,
        question TEXT NOT NULL,
        options TEXT NOT NULL,
        multi INTEGER NOT NULL DEFAULT 0,
        hide_results INTEGER NOT NULL DEFAULT 0,
        ends_at INTEGER,
        status TEXT NOT NULL DEFAULT 'open',
        host_id TEXT,
        host_tag TEXT,
        created_at INTEGER NOT NULL,
        ended_at INTEGER
      );
      CREATE INDEX idx_polls_guild ON polls(guild_id, id DESC);
      CREATE TABLE poll_votes (
        poll_id INTEGER NOT NULL,
        user_id TEXT NOT NULL,
        option INTEGER NOT NULL,
        created_at INTEGER NOT NULL,
        PRIMARY KEY (poll_id, user_id, option)
      );
      CREATE TABLE events (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        guild_id TEXT NOT NULL,
        channel_id TEXT NOT NULL,
        message_id TEXT,
        title TEXT NOT NULL,
        description TEXT,
        location TEXT,
        image TEXT,
        starts_at INTEGER NOT NULL,
        slots INTEGER NOT NULL DEFAULT 0,
        role_id TEXT,
        status TEXT NOT NULL DEFAULT 'open',
        reminded INTEGER NOT NULL DEFAULT 0,
        host_id TEXT,
        host_tag TEXT,
        created_at INTEGER NOT NULL,
        ended_at INTEGER
      );
      CREATE INDEX idx_events_guild ON events(guild_id, starts_at DESC);
      CREATE TABLE event_rsvps (
        event_id INTEGER NOT NULL,
        user_id TEXT NOT NULL,
        user_tag TEXT,
        status TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        PRIMARY KEY (event_id, user_id)
      );
      CREATE TABLE teams (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        guild_id TEXT NOT NULL,
        name TEXT NOT NULL,
        emoji TEXT,
        role_id TEXT,
        leader_id TEXT,
        description TEXT,
        created_at INTEGER NOT NULL
      );
      CREATE INDEX idx_teams_guild ON teams(guild_id);
      CREATE TABLE duty_sessions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        guild_id TEXT NOT NULL,
        user_id TEXT NOT NULL,
        user_tag TEXT,
        started_at INTEGER NOT NULL,
        ended_at INTEGER,
        ended_by TEXT
      );
      CREATE INDEX idx_duty_guild ON duty_sessions(guild_id, started_at DESC);
      CREATE INDEX idx_duty_open ON duty_sessions(guild_id, user_id, ended_at);
      CREATE TABLE reviews (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        guild_id TEXT NOT NULL,
        user_id TEXT NOT NULL,
        user_tag TEXT,
        stars INTEGER NOT NULL,
        comment TEXT,
        about TEXT,
        message_id TEXT,
        channel_id TEXT,
        created_at INTEGER NOT NULL
      );
      CREATE INDEX idx_reviews_guild ON reviews(guild_id, created_at DESC);
    `,
  },
  {
    version: 17,
    name: 'business_central',
    sql: `
      CREATE TABLE biz_projects (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        color TEXT NOT NULL DEFAULT '#39ff88',
        kind TEXT NOT NULL DEFAULT 'outro',
        notes TEXT NOT NULL DEFAULT '',
        archived INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL
      );
      CREATE TABLE biz_clients (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        discord TEXT NOT NULL DEFAULT '',
        whatsapp TEXT NOT NULL DEFAULT '',
        email TEXT NOT NULL DEFAULT '',
        project_id INTEGER,
        notes TEXT NOT NULL DEFAULT '',
        created_at INTEGER NOT NULL
      );
      CREATE TABLE biz_deals (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        client_id INTEGER,
        project_id INTEGER,
        title TEXT NOT NULL,
        total INTEGER NOT NULL DEFAULT 0,
        deposit_paid_at INTEGER,
        final_paid_at INTEGER,
        hosting_monthly INTEGER NOT NULL DEFAULT 0,
        hosting_paid_until INTEGER,
        status TEXT NOT NULL DEFAULT 'andamento',
        due_date INTEGER,
        notes TEXT NOT NULL DEFAULT '',
        created_at INTEGER NOT NULL
      );
      CREATE TABLE biz_entries (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        kind TEXT NOT NULL,
        amount INTEGER NOT NULL,
        category TEXT NOT NULL DEFAULT '',
        description TEXT NOT NULL DEFAULT '',
        date INTEGER NOT NULL,
        project_id INTEGER,
        client_id INTEGER,
        deal_id INTEGER,
        created_at INTEGER NOT NULL
      );
      CREATE TABLE biz_tasks (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        title TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        status TEXT NOT NULL DEFAULT 'todo',
        priority TEXT NOT NULL DEFAULT 'normal',
        due_date INTEGER,
        project_id INTEGER,
        deal_id INTEGER,
        client_id INTEGER,
        created_at INTEGER NOT NULL,
        done_at INTEGER
      );
      CREATE INDEX idx_biz_entries_date ON biz_entries(date);
      CREATE INDEX idx_biz_deals_client ON biz_deals(client_id);
      CREATE INDEX idx_biz_tasks_status ON biz_tasks(status);
    `,
  },
  {
    version: 18,
    name: 'pix_mercado_pago',
    sql: `
      CREATE TABLE guild_secrets (
        guild_id TEXT NOT NULL,
        name TEXT NOT NULL,
        value TEXT NOT NULL,
        meta TEXT,
        updated_at INTEGER NOT NULL,
        PRIMARY KEY (guild_id, name)
      );
      ALTER TABLE store_orders ADD COLUMN payer_email TEXT;
      ALTER TABLE store_orders ADD COLUMN mp_payment_id TEXT;
      ALTER TABLE store_orders ADD COLUMN mp_status TEXT;
      ALTER TABLE store_orders ADD COLUMN mp_expires_at INTEGER;
      CREATE INDEX idx_store_orders_mp ON store_orders(mp_status);
    `,
  },
  {
    version: 19,
    name: 'bot_deliveries',
    sql: `
      ALTER TABLE client_accounts ADD COLUMN guild_ids TEXT;
      CREATE TABLE bot_deliveries (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        guild_id TEXT NOT NULL,
        order_id INTEGER,
        user_id TEXT NOT NULL,
        user_tag TEXT,
        product TEXT,
        bot_id TEXT NOT NULL DEFAULT 'main',
        plan TEXT,
        account_id INTEGER,
        password_enc TEXT,
        bot_name TEXT,
        bio TEXT,
        logo BLOB,
        logo_type TEXT,
        banner BLOB,
        banner_type TEXT,
        target_guild_id TEXT,
        status TEXT NOT NULL DEFAULT 'form',
        expires_at INTEGER,
        reminded_at INTEGER,
        expired_notified_at INTEGER,
        applied_at INTEGER,
        last_error TEXT,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );
      CREATE INDEX idx_bot_deliveries_user ON bot_deliveries(user_id, status);
      CREATE INDEX idx_bot_deliveries_target ON bot_deliveries(target_guild_id);
    `,
  },
  {
    version: 20,
    name: 'bot_delivery_orders',
    sql: `
      CREATE TABLE bot_delivery_orders (
        order_id INTEGER PRIMARY KEY,
        delivery_id INTEGER,
        created_at INTEGER NOT NULL
      );
    `,
  },
  {
    version: 21,
    name: 'central_notifications',
    sql: `
      CREATE TABLE biz_notifications (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        kind TEXT NOT NULL,
        title TEXT NOT NULL,
        body TEXT,
        link TEXT,
        dedupe TEXT UNIQUE,
        read_at INTEGER,
        created_at INTEGER NOT NULL
      );
      CREATE INDEX idx_biz_notifications_unread ON biz_notifications(read_at, id DESC);
      CREATE TABLE biz_meta (
        key TEXT PRIMARY KEY,
        value TEXT
      );
    `,
  },
  {
    version: 22,
    name: 'chatbots',
    sql: `
      CREATE TABLE chatbots (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        public_key TEXT NOT NULL UNIQUE,
        account_id INTEGER,
        name TEXT NOT NULL,
        enabled INTEGER NOT NULL DEFAULT 1,
        config TEXT NOT NULL DEFAULT '{}',
        secrets TEXT,
        verify_token TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );
      CREATE INDEX idx_chatbots_account ON chatbots(account_id);
      CREATE TABLE chatbot_conversations (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        bot_id INTEGER NOT NULL REFERENCES chatbots(id) ON DELETE CASCADE,
        channel TEXT NOT NULL,
        visitor_id TEXT NOT NULL,
        name TEXT,
        status TEXT NOT NULL DEFAULT 'bot',
        unread INTEGER NOT NULL DEFAULT 0,
        last_text TEXT,
        last_at INTEGER NOT NULL,
        created_at INTEGER NOT NULL,
        UNIQUE (bot_id, channel, visitor_id)
      );
      CREATE INDEX idx_chatbot_conv_bot ON chatbot_conversations(bot_id, last_at DESC);
      CREATE TABLE chatbot_messages (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        conversation_id INTEGER NOT NULL REFERENCES chatbot_conversations(id) ON DELETE CASCADE,
        sender TEXT NOT NULL,
        text TEXT NOT NULL,
        meta TEXT,
        ext_id TEXT,
        created_at INTEGER NOT NULL
      );
      CREATE INDEX idx_chatbot_msg_conv ON chatbot_messages(conversation_id, id);
      CREATE UNIQUE INDEX idx_chatbot_msg_ext ON chatbot_messages(conversation_id, ext_id) WHERE ext_id IS NOT NULL;
    `,
  },
  {
    version: 23,
    name: 'oauth_links',
    sql: `
      CREATE TABLE oauth_links (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        provider TEXT NOT NULL,
        provider_user_id TEXT NOT NULL,
        subject TEXT NOT NULL,
        email TEXT,
        name TEXT,
        created_at INTEGER NOT NULL,
        last_login_at INTEGER,
        UNIQUE (provider, provider_user_id),
        UNIQUE (provider, subject)
      );
    `,
  },
  {
    version: 24,
    name: 'support_tickets',
    sql: `
      CREATE TABLE support_tickets (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        token TEXT NOT NULL UNIQUE,
        name TEXT NOT NULL,
        company TEXT NOT NULL,
        contact TEXT NOT NULL,
        category TEXT NOT NULL,
        product TEXT NOT NULL,
        subject TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'open',
        unread INTEGER NOT NULL DEFAULT 1,
        ip_hash TEXT,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        closed_at INTEGER
      );
      CREATE INDEX idx_support_status ON support_tickets (status, updated_at);
      CREATE TABLE support_messages (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        ticket_id INTEGER NOT NULL REFERENCES support_tickets(id) ON DELETE CASCADE,
        sender TEXT NOT NULL,
        text TEXT NOT NULL,
        created_at INTEGER NOT NULL
      );
      CREATE INDEX idx_support_msgs ON support_messages (ticket_id, id);
    `,
  },
];
