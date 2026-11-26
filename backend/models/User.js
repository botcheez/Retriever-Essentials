import mongoose, {mongo, Mongoose} from "mongoose";
import bcrypt from "bcryptjs";
import { SYSTEM_ROLES } from "../config/permissions.js";

const userSchema = new mongoose.Schema({
    // organizationName: {
    //     type: String,
    //     required: true,
    //     unique: true,
    //     trim: true,
    // },

    //email of the person logged in
    email: {
        type: String,
        required: true,
        unique: true,
        trim: true,
        lowercase: true,
    },

    //the hashed password ofthe user (it will be salted/hashed so we are savig the hashed version not the raw one)
    passwordHash: {
        type: String,
        required: true,
        minLength: 9,
    },

    phone: {
        type: String,
        required: true,
        unique: true,
        trim: true,
    },

    profilePicture: {
        type: String,
        default: null,
    },

    //this references the organization the user belongs to
    organization: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Organization",
        required: true,
    },

    //system-wide role, separate from organization roles
    systemRole: {
        type: String,
        enum: Object.values(SYSTEM_ROLES),
        default: SYSTEM_ROLES.USER,
    },

    //whether the account is allowed to access the system
    active: {
        type: Boolean,
        default: true,
    },

    // Optional job title displayed on the user's profile
    jobTitle: {
        type: String,
        trim: true,
        default: "",
        maxlength: 100,
    },

    lastLoginAt: {
        type: Date,
        default: null,
    },

}, {timestamps: true});

//hash the password whenever it is created or changed
userSchema.pre("save", async function () {

    if (!this.isModified("passwordHash")) {
        return;
    }

    const salt = await bcrypt.genSalt(10);

    this.passwordHash = await bcrypt.hash(
        this.passwordHash,
        salt
    );
});

//compare a submitted password with the stored hash
userSchema.methods.comparePassword = async function (password) {

    return await bcrypt.compare(
        password,
        this.passwordHash
    );
};

//prevent password hashes from appearing in JSON responses
userSchema.set("toJSON", {
    transform: function (doc, ret) {
        delete ret.passwordHash;
        delete ret.__v;
        return ret;
    },
});

const User = mongoose.model('User', userSchema);

export default User;