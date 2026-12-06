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

async function approveMembership() {

    try {

        const [email, organizationName, role] =
            process.argv.slice(2);

        if (!email || !organizationName || !role) {

            throw new Error(
                "Usage: node scripts/approveMembership.js " +
                "<email> <organization> <role>"
            );
        }

        if (!Object.values(ORGANIZATION_ROLES).includes(role)) {
            throw new Error("Invalid organization role");
        }

        await connectDB();

        const administrator = await User.findOne({
            email: process.env.SYSTEM_ADMIN_EMAIL
                ?.trim()
                .toLowerCase(),
            systemRole: SYSTEM_ROLES.ADMIN,
            active: true,
        });

        if (!administrator) {
            throw new Error("System administrator not found");
        }

        const user = await User.findOne({
            email: email.trim().toLowerCase(),
        });

        const organization = await Organization.findOne({
            name: organizationName.trim().toLowerCase(),
            active: true,
        });

        if (!user || !organization) {
            throw new Error("User or organization not found");
        }

        const membership = await Membership.findOneAndUpdate(
            {
                user: user._id,
                organization: organization._id,
            },
            {
                $set: {
                    role,
                    status: "active",
                    addedBy: administrator._id,
                    joinedAt: new Date(),
                    revokedAt: null,
                    revokedBy: null,
                    grantedPermissions: [],
                    revokedPermissions: [],
                },
            },
            {
                new: true,
                runValidators: true,
            }
        );

        if (!membership) {
            throw new Error("Existing membership not found");
        }

        console.log(
            `${user.email} approved as ${role} ` +
            `for ${organization.name}`
        );

    }
    catch (error) {

        console.error(error.message);
        process.exitCode = 1;
    }
    finally {

        await mongoose.disconnect();
    }
}

await approveMembership();