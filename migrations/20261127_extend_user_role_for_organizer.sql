-- Run after 20261127_add_user_role.sql. Safe whether role is currently
-- ENUM('user', 'admin') or already includes 'organizer'.
ALTER TABLE `users`
  MODIFY COLUMN `role` ENUM('user', 'admin', 'organizer') NOT NULL DEFAULT 'user';

-- Assign an organizer account manually after verifying the email:
-- UPDATE `users` SET `role` = 'organizer' WHERE `email` = 'organizer@example.com';
