-- CreateTable
CREATE TABLE `users` (
    `id` VARCHAR(30) NOT NULL,
    `user_id` VARCHAR(9) NOT NULL,
    `full_name` VARCHAR(160) NOT NULL,
    `mobile` VARCHAR(16) NULL,
    `email` VARCHAR(254) NOT NULL,
    `password_hash` VARCHAR(255) NOT NULL,
    `referral_code` VARCHAR(7) NOT NULL,
    `sponsor_id` VARCHAR(30) NULL,
    `level` TINYINT UNSIGNED NOT NULL DEFAULT 0,
    `status` ENUM('inactive', 'active') NOT NULL DEFAULT 'inactive',
    `must_change_password` BOOLEAN NOT NULL DEFAULT false,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `users_user_id_key`(`user_id`),
    UNIQUE INDEX `users_referral_code_key`(`referral_code`),
    INDEX `users_sponsor_id_idx`(`sponsor_id`),
    INDEX `users_status_level_idx`(`status`, `level`),
    INDEX `users_email_idx`(`email`),
    INDEX `users_mobile_idx`(`mobile`),
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `admins` (
    `id` VARCHAR(30) NOT NULL,
    `name` VARCHAR(160) NOT NULL,
    `login_id` VARCHAR(80) NOT NULL,
    `email` VARCHAR(254) NULL,
    `password_hash` VARCHAR(255) NOT NULL,
    `totp_secret` VARCHAR(255) NULL,
    `must_change_password` BOOLEAN NOT NULL DEFAULT false,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `admins_login_id_key`(`login_id`),
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `sessions` (
    `id` VARCHAR(30) NOT NULL,
    `token_hash` CHAR(64) NOT NULL,
    `user_id` VARCHAR(30) NULL,
    `admin_id` VARCHAR(30) NULL,
    `expires_at` DATETIME(3) NOT NULL,
    `revoked_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `sessions_token_hash_key`(`token_hash`),
    INDEX `sessions_user_id_expires_at_idx`(`user_id`, `expires_at`),
    INDEX `sessions_admin_id_expires_at_idx`(`admin_id`, `expires_at`),
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `password_reset_tokens` (
    `id` VARCHAR(30) NOT NULL,
    `token_hash` CHAR(64) NOT NULL,
    `user_id` VARCHAR(30) NOT NULL,
    `expires_at` DATETIME(3) NOT NULL,
    `used_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `password_reset_tokens_token_hash_key`(`token_hash`),
    INDEX `password_reset_tokens_user_id_expires_at_idx`(`user_id`, `expires_at`),
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `packages` (
    `id` VARCHAR(30) NOT NULL,
    `level` TINYINT UNSIGNED NOT NULL,
    `name` VARCHAR(80) NOT NULL,
    `price_paise` INTEGER UNSIGNED NOT NULL,
    `gst_rate` DECIMAL(5, 2) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `packages_level_key`(`level`),
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `orders` (
    `id` VARCHAR(30) NOT NULL,
    `user_id` VARCHAR(30) NOT NULL,
    `package_id` VARCHAR(30) NOT NULL,
    `price_paise` INTEGER UNSIGNED NOT NULL,
    `gst_rate` DECIMAL(5, 2) NOT NULL,
    `status` VARCHAR(32) NOT NULL DEFAULT 'pending',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `orders_user_id_status_idx`(`user_id`, `status`),
    INDEX `orders_package_id_idx`(`package_id`),
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `payments` (
    `id` VARCHAR(30) NOT NULL,
    `order_id` VARCHAR(30) NOT NULL,
    `gateway` VARCHAR(40) NOT NULL,
    `gateway_reference` VARCHAR(191) NOT NULL,
    `amount_paise` INTEGER UNSIGNED NOT NULL,
    `status` VARCHAR(32) NOT NULL DEFAULT 'created',
    `captured_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `payments_gateway_reference_key`(`gateway_reference`),
    INDEX `payments_order_id_status_idx`(`order_id`, `status`),
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `webhook_events` (
    `id` VARCHAR(30) NOT NULL,
    `gateway` VARCHAR(40) NOT NULL,
    `event_id` VARCHAR(191) NOT NULL,
    `payload` JSON NOT NULL,
    `received_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `processed_at` DATETIME(3) NULL,

    UNIQUE INDEX `webhook_events_event_id_key`(`event_id`),
    INDEX `webhook_events_gateway_received_at_idx`(`gateway`, `received_at`),
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `invoices` (
    `id` VARCHAR(30) NOT NULL,
    `order_id` VARCHAR(30) NOT NULL,
    `invoice_no` VARCHAR(80) NOT NULL,
    `amount_paise` INTEGER UNSIGNED NOT NULL,
    `issued_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `invoices_invoice_no_key`(`invoice_no`),
    INDEX `invoices_order_id_idx`(`order_id`),
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `refunds` (
    `id` VARCHAR(30) NOT NULL,
    `order_id` VARCHAR(30) NOT NULL,
    `payment_id` VARCHAR(30) NOT NULL,
    `gateway_reference` VARCHAR(191) NULL,
    `amount_paise` INTEGER UNSIGNED NOT NULL,
    `status` VARCHAR(32) NOT NULL DEFAULT 'requested',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `refunds_gateway_reference_key`(`gateway_reference`),
    INDEX `refunds_order_id_idx`(`order_id`),
    INDEX `refunds_payment_id_idx`(`payment_id`),
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `content_items` (
    `id` VARCHAR(30) NOT NULL,
    `type` ENUM('ebook', 'video') NOT NULL,
    `title` VARCHAR(200) NOT NULL,
    `storage_key` VARCHAR(512) NULL,
    `provider_asset_id` VARCHAR(191) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `content_items_type_idx`(`type`),
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `package_content` (
    `package_id` VARCHAR(30) NOT NULL,
    `content_item_id` VARCHAR(30) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `package_content_content_item_id_idx`(`content_item_id`),
    PRIMARY KEY (`package_id`, `content_item_id`)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `content_access` (
    `id` VARCHAR(30) NOT NULL,
    `user_id` VARCHAR(30) NOT NULL,
    `order_id` VARCHAR(30) NOT NULL,
    `content_id` VARCHAR(30) NOT NULL,
    `first_accessed_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `content_access_order_id_idx`(`order_id`),
    INDEX `content_access_content_id_idx`(`content_id`),
    UNIQUE INDEX `content_access_user_id_order_id_content_id_key`(`user_id`, `order_id`, `content_id`),
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `bonus_rules` (
    `id` VARCHAR(30) NOT NULL,
    `type` VARCHAR(40) NOT NULL,
    `amount_paise` INTEGER UNSIGNED NOT NULL,
    `enabled` BOOLEAN NOT NULL DEFAULT true,
    `effective_from` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `bonus_rules_type_key`(`type`),
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ledger_entries` (
    `id` VARCHAR(30) NOT NULL,
    `beneficiary_id` VARCHAR(30) NOT NULL,
    `type` VARCHAR(40) NOT NULL,
    `amount_paise` INTEGER UNSIGNED NOT NULL,
    `source_order_id` VARCHAR(30) NOT NULL,
    `rule_id` VARCHAR(30) NULL,
    `status` ENUM('pending', 'available', 'washed_out', 'cancelled') NOT NULL DEFAULT 'pending',
    `available_at` DATETIME(3) NULL,
    `reverses_id` VARCHAR(30) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `ledger_entries_beneficiary_id_status_available_at_idx`(`beneficiary_id`, `status`, `available_at`),
    INDEX `ledger_entries_rule_id_idx`(`rule_id`),
    INDEX `ledger_entries_reverses_id_idx`(`reverses_id`),
    UNIQUE INDEX `ledger_entries_source_order_id_type_beneficiary_id_key`(`source_order_id`, `type`, `beneficiary_id`),
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `matrix_nodes` (
    `id` VARCHAR(30) NOT NULL,
    `tier` TINYINT UNSIGNED NOT NULL,
    `user_id` VARCHAR(30) NOT NULL,
    `parent_id` VARCHAR(30) NULL,
    `side` VARCHAR(16) NULL,
    `sequence_no` INTEGER UNSIGNED NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `matrix_nodes_parent_id_idx`(`parent_id`),
    UNIQUE INDEX `matrix_nodes_tier_user_id_key`(`tier`, `user_id`),
    UNIQUE INDEX `matrix_nodes_tier_parent_id_side_key`(`tier`, `parent_id`, `side`),
    UNIQUE INDEX `matrix_nodes_tier_sequence_no_key`(`tier`, `sequence_no`),
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `kyc_profiles` (
    `id` VARCHAR(30) NOT NULL,
    `user_id` VARCHAR(30) NOT NULL,
    `pan_ciphertext` LONGBLOB NULL,
    `bank_data_ciphertext` LONGBLOB NULL,
    `pan_hash` CHAR(64) NULL,
    `encryption_key_version` VARCHAR(40) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `kyc_profiles_user_id_key`(`user_id`),
    INDEX `kyc_profiles_pan_hash_idx`(`pan_hash`),
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `withdrawal_requests` (
    `id` VARCHAR(30) NOT NULL,
    `user_id` VARCHAR(30) NOT NULL,
    `amount_paise` INTEGER UNSIGNED NOT NULL,
    `status` VARCHAR(32) NOT NULL DEFAULT 'requested',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `withdrawal_requests_user_id_status_created_at_idx`(`user_id`, `status`, `created_at`),
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `consents` (
    `id` VARCHAR(30) NOT NULL,
    `user_id` VARCHAR(30) NOT NULL,
    `consent_type` VARCHAR(80) NOT NULL,
    `version` VARCHAR(80) NOT NULL,
    `consented_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `consents_user_id_consent_type_consented_at_idx`(`user_id`, `consent_type`, `consented_at`),
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `audit_logs` (
    `id` VARCHAR(30) NOT NULL,
    `actor_user_id` VARCHAR(30) NULL,
    `actor_admin_id` VARCHAR(30) NULL,
    `action` VARCHAR(100) NOT NULL,
    `entity_type` VARCHAR(80) NOT NULL,
    `entity_id` VARCHAR(80) NULL,
    `metadata` JSON NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `audit_logs_actor_user_id_created_at_idx`(`actor_user_id`, `created_at`),
    INDEX `audit_logs_actor_admin_id_created_at_idx`(`actor_admin_id`, `created_at`),
    INDEX `audit_logs_entity_type_entity_id_idx`(`entity_type`, `entity_id`),
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `jobs` (
    `id` VARCHAR(30) NOT NULL,
    `type` VARCHAR(100) NOT NULL,
    `payload` JSON NOT NULL,
    `run_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `attempts` INTEGER UNSIGNED NOT NULL DEFAULT 0,
    `status` ENUM('pending', 'running', 'completed', 'failed', 'cancelled') NOT NULL DEFAULT 'pending',
    `locked_at` DATETIME(3) NULL,
    `unique_key` VARCHAR(191) NOT NULL,
    `last_error` TEXT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `jobs_unique_key_key`(`unique_key`),
    INDEX `jobs_status_run_at_idx`(`status`, `run_at`),
    INDEX `jobs_type_idx`(`type`),
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `users` ADD CONSTRAINT `users_sponsor_id_fkey` FOREIGN KEY (`sponsor_id`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `sessions` ADD CONSTRAINT `sessions_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `sessions` ADD CONSTRAINT `sessions_admin_id_fkey` FOREIGN KEY (`admin_id`) REFERENCES `admins`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `password_reset_tokens` ADD CONSTRAINT `password_reset_tokens_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `orders` ADD CONSTRAINT `orders_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `orders` ADD CONSTRAINT `orders_package_id_fkey` FOREIGN KEY (`package_id`) REFERENCES `packages`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `payments` ADD CONSTRAINT `payments_order_id_fkey` FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `invoices` ADD CONSTRAINT `invoices_order_id_fkey` FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `refunds` ADD CONSTRAINT `refunds_order_id_fkey` FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `refunds` ADD CONSTRAINT `refunds_payment_id_fkey` FOREIGN KEY (`payment_id`) REFERENCES `payments`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `package_content` ADD CONSTRAINT `package_content_package_id_fkey` FOREIGN KEY (`package_id`) REFERENCES `packages`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `package_content` ADD CONSTRAINT `package_content_content_item_id_fkey` FOREIGN KEY (`content_item_id`) REFERENCES `content_items`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `content_access` ADD CONSTRAINT `content_access_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `content_access` ADD CONSTRAINT `content_access_order_id_fkey` FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `content_access` ADD CONSTRAINT `content_access_content_id_fkey` FOREIGN KEY (`content_id`) REFERENCES `content_items`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ledger_entries` ADD CONSTRAINT `ledger_entries_beneficiary_id_fkey` FOREIGN KEY (`beneficiary_id`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ledger_entries` ADD CONSTRAINT `ledger_entries_source_order_id_fkey` FOREIGN KEY (`source_order_id`) REFERENCES `orders`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ledger_entries` ADD CONSTRAINT `ledger_entries_rule_id_fkey` FOREIGN KEY (`rule_id`) REFERENCES `bonus_rules`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ledger_entries` ADD CONSTRAINT `ledger_entries_reverses_id_fkey` FOREIGN KEY (`reverses_id`) REFERENCES `ledger_entries`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `matrix_nodes` ADD CONSTRAINT `matrix_nodes_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `matrix_nodes` ADD CONSTRAINT `matrix_nodes_parent_id_fkey` FOREIGN KEY (`parent_id`) REFERENCES `matrix_nodes`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `kyc_profiles` ADD CONSTRAINT `kyc_profiles_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `withdrawal_requests` ADD CONSTRAINT `withdrawal_requests_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `consents` ADD CONSTRAINT `consents_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `audit_logs` ADD CONSTRAINT `audit_logs_actor_user_id_fkey` FOREIGN KEY (`actor_user_id`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `audit_logs` ADD CONSTRAINT `audit_logs_actor_admin_id_fkey` FOREIGN KEY (`actor_admin_id`) REFERENCES `admins`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddCheckConstraint
ALTER TABLE `users` ADD CONSTRAINT `users_level_range_check` CHECK (`level` BETWEEN 0 AND 4);

-- AddCheckConstraint
ALTER TABLE `packages` ADD CONSTRAINT `packages_level_range_check` CHECK (`level` BETWEEN 1 AND 4);

-- AddCheckConstraint
ALTER TABLE `matrix_nodes` ADD CONSTRAINT `matrix_nodes_tier_range_check` CHECK (`tier` BETWEEN 1 AND 4);

-- AddCheckConstraint
ALTER TABLE `matrix_nodes` ADD CONSTRAINT `matrix_nodes_sequence_positive_check` CHECK (`sequence_no` > 0);

-- AddCheckConstraint
ALTER TABLE `withdrawal_requests` ADD CONSTRAINT `withdrawal_requests_minimum_amount_check`
  CHECK (`amount_paise` >= 50000);

-- Enforce that sessions belong to exactly one user or admin.
CREATE TRIGGER `sessions_single_owner_insert`
BEFORE INSERT ON `sessions`
FOR EACH ROW
BEGIN
  IF (NEW.`user_id` IS NULL AND NEW.`admin_id` IS NULL)
    OR (NEW.`user_id` IS NOT NULL AND NEW.`admin_id` IS NOT NULL)
  THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'A session must belong to exactly one user or admin';
  END IF;
END;

CREATE TRIGGER `sessions_single_owner_update`
BEFORE UPDATE ON `sessions`
FOR EACH ROW
BEGIN
  IF (NEW.`user_id` IS NULL AND NEW.`admin_id` IS NULL)
    OR (NEW.`user_id` IS NOT NULL AND NEW.`admin_id` IS NOT NULL)
  THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'A session must belong to exactly one user or admin';
  END IF;
END;

-- A matrix root has no parent or side; non-root nodes require both.
CREATE TRIGGER `matrix_nodes_parent_side_insert`
BEFORE INSERT ON `matrix_nodes`
FOR EACH ROW
BEGIN
  IF (NEW.`parent_id` IS NULL AND NEW.`side` IS NOT NULL)
    OR (NEW.`parent_id` IS NOT NULL AND NEW.`side` IS NULL)
  THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'Matrix parent and side must both be null or both be set';
  END IF;
END;

CREATE TRIGGER `matrix_nodes_parent_side_update`
BEFORE UPDATE ON `matrix_nodes`
FOR EACH ROW
BEGIN
  IF (NEW.`parent_id` IS NULL AND NEW.`side` IS NOT NULL)
    OR (NEW.`parent_id` IS NOT NULL AND NEW.`side` IS NULL)
  THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'Matrix parent and side must both be null or both be set';
  END IF;
END;

-- Enforce that ledger entries cannot be deleted and only status/available_at can change.
CREATE TRIGGER `ledger_entries_immutable_update`
BEFORE UPDATE ON `ledger_entries`
FOR EACH ROW
BEGIN
  IF NOT (NEW.`id` <=> OLD.`id`)
    OR NOT (NEW.`beneficiary_id` <=> OLD.`beneficiary_id`)
    OR NOT (NEW.`type` <=> OLD.`type`)
    OR NOT (NEW.`amount_paise` <=> OLD.`amount_paise`)
    OR NOT (NEW.`source_order_id` <=> OLD.`source_order_id`)
    OR NOT (NEW.`rule_id` <=> OLD.`rule_id`)
    OR NOT (NEW.`reverses_id` <=> OLD.`reverses_id`)
    OR NOT (NEW.`created_at` <=> OLD.`created_at`)
  THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'Only status and available_at may change on ledger entries';
  END IF;
END;

-- Enforce ledger append-only behavior.
CREATE TRIGGER `ledger_entries_immutable_delete`
BEFORE DELETE ON `ledger_entries`
FOR EACH ROW
SIGNAL SQLSTATE '45000'
  SET MESSAGE_TEXT = 'Ledger entries cannot be deleted';
