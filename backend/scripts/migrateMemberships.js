import "dotenv/config";
import mongoose from "mongoose";

import { connectDB } from "../lib/db.js";

import User from "../models/User.js";
import Organization from "../models/Organization.js";
import Membership from "../models/Membership.js";

import {
    SYSTEM_ROLES,
    ORGANIZATION_ROLES,
} from "../config/permissions.js";

async function migrateMemberships() {

    try {

        const adminEmail = process.env.SYSTEM_ADMIN_EMAIL
            ?.trim()
            .toLowerCase();

        if (!adminEmail) {
            throw new Error("SYSTEM_ADMIN_EMAIL is required");
        }

        await connectDB();

        const administrator = await User.findOne({
            email: adminEmail,
        });

        if (!administrator) {
            throw new Error(
                "Administrator account was not found"
            );
        }

        const users = await User.find();

        console.log(`Found ${users.length} existing users`);

        // Create membership records for existing users
        for (const user of users) {

            if (!user.organization) {

                console.log(
                    `Skipping ${user.email}: no organization`
                );

                continue;
            }

            const organization = await Organization.findById(
                user.organization
            );

            if (!organization) {

                console.log(
                    `Skipping ${user.email}: organization not found`
                );

                continue;
            }

            const result = await Membership.updateOne(
                {
                    user: user._id,
                    organization: organization._id,
                },
                {
                    $setOnInsert: {
                        role: ORGANIZATION_ROLES.STAFF,
                        status: "pending",
                        addedBy: administrator._id,
                    },
                },
                {
                    upsert: true,
                    runValidators: true,
                }
            );

            if (result.upsertedCount > 0) {

                console.log(
                    `Created pending membership for ${user.email}`
                );
            }
            else {

                console.log(
                    `Membership already exists for ${user.email}`
                );
            }
        }

        // Assign system administrator access
        administrator.systemRole = SYSTEM_ROLES.ADMIN;
        administrator.active = true;

        await administrator.save();

        console.log(
            `System administrator assigned: ${administrator.email}`
        );

        console.log("Membership migration completed");

    }
    catch (error) {

        console.error("Migration failed:", error.message);

        process.exitCode = 1;
    }
    finally {

        await mongoose.disconnect();
    }
}

await migrateMemberships();