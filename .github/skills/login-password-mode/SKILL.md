---
name: login-password-mode
user-invocable: true
description: "Use when implementing or debugging a login/password authentication mode in the workspace. Guides the agent through requirement gathering, secure design, UI/validation behavior, and code changes."
---

# Login Password Mode Skill

## When to use
Use this skill when you need to:
- implement or fix login/password authentication in the current web app
- design secure password handling and user session flow
- convert a simple form into a robust auth mode
- validate login form UX, error handling, and success flow

## Workflow
1. Review existing files and any current login or auth-related code.
2. Clarify the intended login flow, what a successful login means, and the expected UI state.
3. Identify how passwords are entered, validated, and stored or compared.
4. Propose a secure implementation plan for the login/password mode.
5. Implement front-end form behavior, validation messages, and any needed code changes.
6. Test the login flow for valid credentials, invalid credentials, empty fields, and edge cases.

## Completion criteria
- Login/password form is visible and behaves correctly
- Password input is handled securely and validation is applied
- Error messages appear for invalid credentials or missing input
- Successful login transitions to the correct app state or page

## Example prompts
- "Use this skill to implement login/password authentication for the Kassa app."
- "Fix the login password mode so the form validates and shows error messages."
- "Review the current login flow and make it secure for production."
