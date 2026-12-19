-- vrp_battleroyale
CREATE TABLE IF NOT EXISTS `br_players` (
  `user_id` INT NOT NULL,
  `coins`   INT NOT NULL DEFAULT 0,
  `kills`   INT NOT NULL DEFAULT 0,
  `deaths`  INT NOT NULL DEFAULT 0,
  `wins`    INT NOT NULL DEFAULT 0,
  `matches` INT NOT NULL DEFAULT 0,
  PRIMARY KEY (`user_id`),
  KEY `idx_rank` (`wins`, `kills`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS `br_skins` (
  `id`       INT NOT NULL AUTO_INCREMENT,
  `user_id`  INT NOT NULL,
  `skin`     VARCHAR(64) NOT NULL,
  `equipped` TINYINT(1) NOT NULL DEFAULT 0,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uniq_user_skin` (`user_id`, `skin`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS `br_lootspots` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `x` FLOAT NOT NULL, `y` FLOAT NOT NULL, `z` FLOAT NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS `br_vehicle_spawns` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `model` VARCHAR(32) NOT NULL,
  `x` FLOAT NOT NULL, `y` FLOAT NOT NULL, `z` FLOAT NOT NULL, `h` FLOAT NOT NULL DEFAULT 0,
  `spawn_at` INT NOT NULL DEFAULT 0,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
