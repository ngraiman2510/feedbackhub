export interface GoogleAuthorization {
  authorization_url: string;
}

export interface MessageResponse {
  message: string;
}

export interface PasswordResetInput {
  token: string;
  password: string;
}

export interface ProfileInput {
  /** `null` clears the name. */
  full_name: string | null;
}

export interface GoogleCallbackInput {
  code: string;
  state: string;
}

/** What other pages can pass to /login through the router's `location.state`. */
export interface LoginLocationState {
  from?: string;
  passwordWasReset?: boolean;
}
