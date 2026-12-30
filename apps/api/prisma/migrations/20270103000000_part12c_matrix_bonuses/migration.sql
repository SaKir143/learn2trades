CREATE TABLE `matrix_bonus_progress` (
    `node_id` VARCHAR(30) NOT NULL,
    `relative_level` TINYINT UNSIGNED NOT NULL,
    `member_count` INT UNSIGNED NOT NULL DEFAULT 0,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,
    PRIMARY KEY (`node_id`, `relative_level`),
    CONSTRAINT `matrix_bonus_progress_node_id_fkey`
        FOREIGN KEY (`node_id`) REFERENCES `matrix_nodes` (`id`)
        ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `matrix_bonus_batches` (
    `id` VARCHAR(30) NOT NULL,
    `member_id` VARCHAR(30) NOT NULL,
    `tier` TINYINT UNSIGNED NOT NULL,
    `relative_level` TINYINT UNSIGNED NOT NULL,
    `batch_number` INT UNSIGNED NOT NULL,
    `gross_paise` INT UNSIGNED NOT NULL,
    `fee_paise` INT UNSIGNED NOT NULL,
    `net_paise` INT UNSIGNED NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    PRIMARY KEY (`id`),
    UNIQUE KEY `matrix_bonus_member_tier_level_batch_key`
        (`member_id`, `tier`, `relative_level`, `batch_number`),
    KEY `matrix_bonus_batches_member_id_tier_idx` (`member_id`, `tier`),
    CONSTRAINT `matrix_bonus_batches_member_id_fkey`
        FOREIGN KEY (`member_id`) REFERENCES `users` (`id`)
        ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
