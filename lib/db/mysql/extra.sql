CREATE TABLE web_sessions (
 sid VARCHAR(128) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
 payload MEDIUMTEXT NOT NULL, expires_at DATETIME(3) NOT NULL, INDEX session_expiry(expires_at)
);
CREATE TABLE email_locks(bucket SMALLINT UNSIGNED PRIMARY KEY);
CREATE TABLE member_blocks(
 owner_id INT NOT NULL, peer_id INT NOT NULL, PRIMARY KEY(owner_id,peer_id),INDEX(peer_id,owner_id),
 FOREIGN KEY(owner_id) REFERENCES users(id) ON DELETE CASCADE, FOREIGN KEY(peer_id) REFERENCES users(id) ON DELETE CASCADE,
 CHECK(owner_id<>peer_id)
);
CREATE TABLE saved_posts(
 owner_id INT NOT NULL,post_id INT NOT NULL,saved_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
 PRIMARY KEY(owner_id,post_id), FOREIGN KEY(owner_id) REFERENCES users(id) ON DELETE CASCADE, FOREIGN KEY(post_id) REFERENCES posts(id) ON DELETE CASCADE
);
CREATE TABLE community_cases(
 id INT AUTO_INCREMENT PRIMARY KEY,reporter INT NOT NULL,kind VARCHAR(16) NOT NULL CHECK(kind IN ('post','comment','user','deletion')),
 target INT NOT NULL,reason VARCHAR(800) NOT NULL,created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
 decision VARCHAR(16) CHECK(decision IN ('dismiss','resolve','review','cancel')),reviewer INT,reviewed_at DATETIME(3),
 pending TINYINT GENERATED ALWAYS AS (IF(decision IS NULL OR decision='review',1,NULL)) STORED,
 UNIQUE KEY case_pending(reporter,kind,target,pending),INDEX cases_queue(pending,id),
 FOREIGN KEY(reporter) REFERENCES users(id) ON DELETE CASCADE,FOREIGN KEY(reviewer) REFERENCES users(id) ON DELETE SET NULL
);
CREATE TABLE moderated_comments(
 comment_id INT PRIMARY KEY,reviewer INT,hidden_at DATETIME(3) DEFAULT CURRENT_TIMESTAMP(3),
 FOREIGN KEY(comment_id) REFERENCES post_comments(id) ON DELETE CASCADE,FOREIGN KEY(reviewer) REFERENCES users(id) ON DELETE SET NULL
);
CREATE TABLE member_preferences(
 user_id INT PRIMARY KEY,badge VARCHAR(16) CHECK(badge IN ('scholar','official')),seen_at DATETIME(3),active_on DATE,
 FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE TABLE site_counts(day DATE PRIMARY KEY,visits BIGINT NOT NULL DEFAULT 0);
CREATE TABLE mobile_push(
 session_id INT PRIMARY KEY,device_token VARCHAR(512) CHARACTER SET ascii COLLATE ascii_bin NOT NULL UNIQUE CHECK(length(device_token) BETWEEN 32 AND 512),
 FOREIGN KEY(session_id) REFERENCES user_tokens(id) ON DELETE CASCADE
);
CREATE TABLE story_views(
 story_id INT NOT NULL,viewer_id INT NOT NULL,viewed_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),PRIMARY KEY(story_id,viewer_id),
 FOREIGN KEY(story_id) REFERENCES stories(id) ON DELETE CASCADE,FOREIGN KEY(viewer_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE TABLE pinned_groups(
 owner_id INT NOT NULL,group_id INT NOT NULL,pinned_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),PRIMARY KEY(owner_id,group_id),
 FOREIGN KEY(owner_id) REFERENCES users(id) ON DELETE CASCADE,FOREIGN KEY(group_id) REFERENCES chat_groups(id) ON DELETE CASCADE
);
CREATE TABLE room_assets(
 id CHAR(36) PRIMARY KEY,owner_id INT NOT NULL,src TEXT NOT NULL,secret TEXT NOT NULL,mime VARCHAR(255) NOT NULL,
 created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),FOREIGN KEY(owner_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX launch_comment_time ON post_comments(post_id,created_at DESC);
CREATE INDEX launch_incoming_time ON direct_messages(recipient_id,created_at DESC);
CREATE INDEX group_incoming ON chat_messages(group_id,created_at DESC);
CREATE TABLE tollab_schema(version INT PRIMARY KEY);
INSERT INTO tollab_schema(version) VALUES(1);
