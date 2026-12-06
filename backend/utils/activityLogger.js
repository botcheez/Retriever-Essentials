import ActivityLog from "../models/ActivityLog.js";

export async function logActivity({

    actor = null,
    organization = null,
    action,
    category,
    description,
    targetId = null,
    targetType = "",
    metadata = {},

}) {

    return await ActivityLog.create({

        actor,
        organization,
        action,
        category,
        description,
        targetId,
        targetType,
        metadata,

    });
}