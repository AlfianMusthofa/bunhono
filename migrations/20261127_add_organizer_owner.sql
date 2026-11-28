ALTER TABLE `organizers`
  ADD COLUMN `ownerUserId` INT NULL,
  ADD UNIQUE INDEX `organizers_owner_user_id_unique` (`ownerUserId`),
  ADD CONSTRAINT `organizers_owner_user_fk`
    FOREIGN KEY (`ownerUserId`) REFERENCES `users` (`id`)
    ON DELETE SET NULL;
