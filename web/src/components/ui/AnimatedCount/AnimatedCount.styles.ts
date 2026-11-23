import { cva } from "class-variance-authority";

/**
 * `.as-count` is a keyframe hook: `[data-animate="true"]` plays `as-count-in`
 * on the web (app.css). It stays until task 4 moves the cross-fade to `motion`.
 */
export const animatedCount = cva("as-count");
