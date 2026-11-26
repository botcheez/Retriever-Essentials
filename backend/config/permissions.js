//system-wide roles
export const SYSTEM_ROLES = Object.freeze({
    ADMIN: "system_admin",
    USER: "user",
});

//organization-specific roles
export const ORGANIZATION_ROLES = Object.freeze({
    LEAD: "org_lead",
    STAFF: "staff",
    VIEWER: "viewer",
});

//all supported permissions
export const PERMISSIONS = Object.freeze({
    ORGANIZATION_VIEW: "organization:view",
    ORGANIZATION_CREATE: "organization:create",
    ORGANIZATION_EDIT: "organization:edit",
    ORGANIZATION_ARCHIVE: "organization:archive",

    MEMBERS_VIEW: "members:view",
    MEMBERS_ADD: "members:add",
    MEMBERS_REMOVE: "members:remove",
    MEMBERS_MANAGE: "members:manage",

    DATA_VIEW: "data:view",
    DATA_UPLOAD: "data:upload",
    DATA_EDIT: "data:edit",
    DATA_DELETE: "data:delete",
    DATA_EXPORT: "data:export",

    VISUALIZATION_VIEW: "visualization:view",
    VISUALIZATION_CREATE: "visualization:create",
    VISUALIZATION_EDIT: "visualization:edit",
    VISUALIZATION_DELETE: "visualization:delete",

    ACTIVITY_VIEW: "activity:view",
    ANALYTICS_GLOBAL: "analytics:global",

    STORIES_VIEW: "stories:view",
    STORIES_CREATE: "stories:create",
    STORIES_MANAGE: "stories:manage",
});

//permissions that can only be granted to system administrators
export const SYSTEM_ONLY_PERMISSIONS = [
    PERMISSIONS.ORGANIZATION_CREATE,
    PERMISSIONS.ORGANIZATION_ARCHIVE,
    PERMISSIONS.ANALYTICS_GLOBAL,
];

//default permissions for each organization role
export const ROLE_PERMISSIONS = {

    [ORGANIZATION_ROLES.LEAD]: Object.values(PERMISSIONS)
        .filter(permission =>
            !SYSTEM_ONLY_PERMISSIONS.includes(permission)
        ),

    [ORGANIZATION_ROLES.STAFF]: [
        PERMISSIONS.ORGANIZATION_VIEW,
        PERMISSIONS.DATA_VIEW,
        PERMISSIONS.DATA_UPLOAD,
        PERMISSIONS.VISUALIZATION_VIEW,
        PERMISSIONS.VISUALIZATION_CREATE,
        PERMISSIONS.VISUALIZATION_EDIT,
        PERMISSIONS.STORIES_VIEW,
        PERMISSIONS.STORIES_CREATE,
    ],

    [ORGANIZATION_ROLES.VIEWER]: [
        PERMISSIONS.ORGANIZATION_VIEW,
        PERMISSIONS.DATA_VIEW,
        PERMISSIONS.VISUALIZATION_VIEW,
        PERMISSIONS.STORIES_VIEW,
    ],
};

//calculate a member's effective permissions
export function getEffectivePermissions(membership) {

    if (!membership || membership.status !== "active") {
        return [];
    }

    const defaults = ROLE_PERMISSIONS[membership.role] || [];

    const permissions = new Set([
        ...defaults,
        ...(membership.grantedPermissions || []),
    ]);

    for (const permission of membership.revokedPermissions || []) {
        permissions.delete(permission);
    }

    //never allow organization roles to receive system-only permissions
    return [...permissions].filter(permission =>
        Object.values(PERMISSIONS).includes(permission) &&
        !SYSTEM_ONLY_PERMISSIONS.includes(permission)
    );
}