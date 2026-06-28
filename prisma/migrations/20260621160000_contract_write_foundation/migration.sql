ALTER TABLE `contract_orders`
    ADD COLUMN `version` INTEGER NOT NULL DEFAULT 1,
    ADD COLUMN `management_customer_id` VARCHAR(191) NULL,
    ADD COLUMN `management_employee_id` VARCHAR(191) NULL,
    ADD COLUMN `source_list_name_snapshot` VARCHAR(191) NULL,
    ADD COLUMN `source_snapshot_json` JSON NULL,
    ADD COLUMN `confirmed_at` DATETIME(3) NULL,
    ADD COLUMN `confirmed_by_employee_id` VARCHAR(191) NULL,
    ADD INDEX `idx_contract_orders_management_customer`(`management_customer_id`),
    ADD INDEX `idx_contract_orders_management_employee`(`management_employee_id`, `created_at`),
    ADD CONSTRAINT `chk_contract_orders_version` CHECK (`version` >= 1);

CREATE TABLE `contract_write_controls` (
    `website_user_id` INTEGER NOT NULL,
    `write_owner` VARCHAR(20) NOT NULL DEFAULT 'WEBSITE',
    `version` INTEGER NOT NULL DEFAULT 1,
    `reason` VARCHAR(255) NULL,
    `changed_by_employee_id` VARCHAR(191) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),

    INDEX `idx_contract_write_controls_owner_updated`(`write_owner`, `updated_at`),
    PRIMARY KEY (`website_user_id`),
    CONSTRAINT `chk_contract_write_controls_owner`
        CHECK (`write_owner` IN ('WEBSITE', 'MANAGEMENT', 'FROZEN')),
    CONSTRAINT `chk_contract_write_controls_version`
        CHECK (`version` >= 1),
    CONSTRAINT `fk_contract_write_controls_user`
        FOREIGN KEY (`website_user_id`) REFERENCES `user`(`id`)
        ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `contract_write_control_audits` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `website_user_id` INTEGER NOT NULL,
    `previous_write_owner` VARCHAR(20) NOT NULL,
    `next_write_owner` VARCHAR(20) NOT NULL,
    `previous_version` INTEGER NOT NULL,
    `next_version` INTEGER NOT NULL,
    `changed_by_employee_id` VARCHAR(191) NOT NULL,
    `reason` VARCHAR(255) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `idx_contract_write_control_audits_user_created`(`website_user_id`, `created_at`),
    INDEX `idx_contract_write_control_audits_employee_created`(`changed_by_employee_id`, `created_at`),
    PRIMARY KEY (`id`),
    CONSTRAINT `chk_contract_write_control_audits_previous_owner`
        CHECK (`previous_write_owner` IN ('WEBSITE', 'MANAGEMENT', 'FROZEN')),
    CONSTRAINT `chk_contract_write_control_audits_next_owner`
        CHECK (`next_write_owner` IN ('WEBSITE', 'MANAGEMENT', 'FROZEN')),
    CONSTRAINT `fk_contract_write_control_audits_user`
        FOREIGN KEY (`website_user_id`) REFERENCES `user`(`id`)
        ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `contract_commands` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `operation_id` VARCHAR(64) NOT NULL,
    `request_id` VARCHAR(64) NOT NULL,
    `command_type` VARCHAR(30) NOT NULL,
    `request_hash` CHAR(64) NOT NULL,
    `status` VARCHAR(20) NOT NULL,
    `website_user_id` INTEGER NOT NULL,
    `employee_id` VARCHAR(191) NOT NULL,
    `contract_order_id` INTEGER NULL,
    `expected_version` INTEGER NULL,
    `result_version` INTEGER NULL,
    `response_json` JSON NULL,
    `error_code` VARCHAR(50) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `completed_at` DATETIME(3) NULL,

    UNIQUE INDEX `uq_contract_commands_operation`(`operation_id`),
    INDEX `idx_contract_commands_user_created`(`website_user_id`, `created_at`),
    INDEX `idx_contract_commands_contract_created`(`contract_order_id`, `created_at`),
    INDEX `idx_contract_commands_status_created`(`status`, `created_at`),
    PRIMARY KEY (`id`),
    CONSTRAINT `chk_contract_commands_type`
        CHECK (`command_type` IN ('CREATE', 'UPDATE_DRAFT', 'CONFIRM')),
    CONSTRAINT `chk_contract_commands_status`
        CHECK (`status` IN ('PROCESSING', 'SUCCEEDED', 'FAILED')),
    CONSTRAINT `fk_contract_commands_user`
        FOREIGN KEY (`website_user_id`) REFERENCES `user`(`id`)
        ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT `fk_contract_commands_contract`
        FOREIGN KEY (`contract_order_id`) REFERENCES `contract_orders`(`id`)
        ON DELETE SET NULL ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `contract_change_audits` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `contract_order_id` INTEGER NULL,
    `contract_no` VARCHAR(50) NOT NULL,
    `website_user_id` INTEGER NOT NULL,
    `command_id` BIGINT NULL,
    `command_type` VARCHAR(30) NOT NULL,
    `contract_version` INTEGER NOT NULL,
    `employee_id` VARCHAR(191) NOT NULL,
    `before_json` JSON NULL,
    `after_json` JSON NULL,
    `changed_fields_json` JSON NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `idx_contract_change_audits_contract_created`(`contract_order_id`, `created_at`),
    INDEX `idx_contract_change_audits_user_created`(`website_user_id`, `created_at`),
    INDEX `idx_contract_change_audits_command`(`command_id`),
    INDEX `idx_contract_change_audits_employee_created`(`employee_id`, `created_at`),
    PRIMARY KEY (`id`),
    CONSTRAINT `chk_contract_change_audits_type`
        CHECK (`command_type` IN ('CREATE', 'UPDATE_DRAFT', 'CONFIRM')),
    CONSTRAINT `fk_contract_change_audits_contract`
        FOREIGN KEY (`contract_order_id`) REFERENCES `contract_orders`(`id`)
        ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT `fk_contract_change_audits_user`
        FOREIGN KEY (`website_user_id`) REFERENCES `user`(`id`)
        ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT `fk_contract_change_audits_command`
        FOREIGN KEY (`command_id`) REFERENCES `contract_commands`(`id`)
        ON DELETE SET NULL ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `contract_daily_sequences` (
    `business_date` DATE NOT NULL,
    `last_sequence` INTEGER NOT NULL,
    `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),

    PRIMARY KEY (`business_date`),
    CONSTRAINT `chk_contract_daily_sequences_range`
        CHECK (`last_sequence` BETWEEN 0 AND 9999)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
