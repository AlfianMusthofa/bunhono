-- Add this column before deploying the backend code to an existing database.
ALTER TABLE `users`
  ADD COLUMN `role` ENUM('user', 'admin') NOT NULL DEFAULT 'user';

-- After verifying the target account, assign admin manually, for example:
-- UPDATE `users` SET `role` = 'admin' WHERE `email` = 'admin@example.com';
