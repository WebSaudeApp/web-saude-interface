import { useCallback, useEffect, useRef, useState } from "react";
import { AuthService } from "@/services/AuthService";
import type { Session } from "@/types/Entities";

type GoogleAuthButtonProps = {
  onSuccess: (session: Session) => void;
  onError: (error: string) => void;
  disabled?: boolean;
};

declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize: (config: {
            client_id: string;
            callback: (response: { credential: string }) => void;
            auto_select?: boolean;
            cancel_on_tap_outside?: boolean;
          }) => void;
          renderButton: (
            parent: HTMLElement,
            options: {
              type?: "standard" | "icon";
              theme?: "outline" | "filled_blue" | "filled_black";
              size?: "large" | "medium" | "small";
              text?: "signin_with" | "signup_with" | "continue_with" | "signin";
              shape?: "rectangular" | "pill" | "circle" | "square";
              logo_alignment?: "left" | "center";
              width?: number | string;
              locale?: string;
            },
          ) => void;
          prompt: (
            callback?: (notification: {
              isNotDisplayed: () => boolean;
              isSkippedMoment: () => boolean;
              isDismissedMoment: () => boolean;
            }) => void,
          ) => void;
        };
      };
    };
  }
}

export default function GoogleAuthButton({
  onSuccess,
  onError,
  disabled = false,
}: GoogleAuthButtonProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [isScriptLoaded, setIsScriptLoaded] = useState(false);
  const [isAuthenticating, setIsAuthenticating] = useState(false);

  const clientId =
    process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ||
    "887923750659-nh7e4sjoq4g9cuce091au12a6mibgkjo.apps.googleusercontent.com";

  const handleCredentialResponse = useCallback(
    async (response: { credential: string }) => {
      if (!response.credential) {
        onError("Não foi possível obter a credencial do Google.");
        return;
      }

      try {
        setIsAuthenticating(true);
        const session = await AuthService.googleLogin({
          idToken: response.credential,
        });
        onSuccess(session);
      } catch (err: unknown) {
        if (err instanceof Error) {
          onError(err.message || "Falha na autenticação com Google.");
        } else {
          onError("Falha na autenticação com Google.");
        }
      } finally {
        setIsAuthenticating(false);
      }
    },
    [onError, onSuccess],
  );

  // Carrega o script do Google Identity Services dinamicamente apenas no client
  useEffect(() => {
    if (typeof window === "undefined") return;

    if (window.google?.accounts?.id) {
      setIsScriptLoaded(true);
      return;
    }

    const existingScript = document.getElementById("google-gsi-client");
    if (existingScript) {
      existingScript.addEventListener("load", () => setIsScriptLoaded(true));
      return;
    }

    const script = document.createElement("script");
    script.id = "google-gsi-client";
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.defer = true;
    script.onload = () => setIsScriptLoaded(true);
    document.body.appendChild(script);
  }, []);

  useEffect(() => {
    if (!isScriptLoaded || !window.google || !containerRef.current) {
      return;
    }

    try {
      window.google.accounts.id.initialize({
        client_id: clientId,
        callback: handleCredentialResponse,
      });

      containerRef.current.innerHTML = "";
      window.google.accounts.id.renderButton(containerRef.current, {
        type: "standard",
        theme: "outline",
        size: "large",
        text: "continue_with",
        shape: "rectangular",
        logo_alignment: "left",
        width: 376,
        locale: "pt-BR",
      });
    } catch (err) {
      console.error("Erro ao inicializar Google Sign-In", err);
    }
  }, [isScriptLoaded, clientId, handleCredentialResponse]);

  const handleManualClick = () => {
    if (disabled || isAuthenticating) return;

    if (window.google?.accounts?.id) {
      window.google.accounts.id.prompt();
    } else {
      onError("O serviço de login do Google ainda não foi carregado.");
    }
  };

  return (
    <div className="google-btn-wrapper">
      <div
        ref={containerRef}
        style={{
          width: "100%",
          display: "flex",
          justifyContent: "center",
        }}
      >
        <button
          className="btn btn-google btn-lg"
          type="button"
          onClick={handleManualClick}
          disabled={disabled || isAuthenticating}
        >
          <svg viewBox="0 0 48 48" aria-hidden="true">
            <path
              fill="#EA4335"
              d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.6 17.7 9.5 24 9.5z"
            />
            <path
              fill="#4285F4"
              d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.5 5.8c4.4-4.1 7.1-10.1 7.1-17.5z"
            />
            <path
              fill="#FBBC05"
              d="M10.5 28.7c-.5-1.4-.8-3-.8-4.7s.3-3.2.8-4.7l-7.9-6.1C.9 16.400 0 20.100 0 24s.9 7.6 2.600 10.800l7.900-6.100z"
            />
            <path
              fill="#34A853"
              d="M24 48c6.500 0 11.900-2.100 15.900-5.800l-7.500-5.800c-2.100 1.400-4.800 2.300-8.400 2.300-6.300 0-11.600-4.100-13.500-9.800l-7.900 6.100C6.500 42.600 14.600 48 24 48z"
            />
          </svg>
          {isAuthenticating ? "Autenticando..." : "Continuar com o Google"}
        </button>
      </div>
    </div>
  );
}
