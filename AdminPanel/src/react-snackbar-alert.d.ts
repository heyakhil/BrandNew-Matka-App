declare module "react-snackbar-alert" {
  import type { ComponentType, ReactElement, ReactNode } from "react";

  export type SnackbarTheme =
    | "default"
    | "info"
    | "success"
    | "warning"
    | "error";

  export type SnackbarOptions = {
    animationTimeout?: number;
    data?: unknown;
    dismissable?: boolean;
    message: string;
    pauseOnHover?: boolean;
    progressBar?: boolean;
    sticky?: boolean;
    theme?: SnackbarTheme;
    timeout?: number;
  };

  export type CreateSnackbar = (options: SnackbarOptions) => void;

  export type SnackbarInjectedProps = {
    createSnackbar: CreateSnackbar;
  };

  export type SnackbarComponentProps = {
    dismissable: boolean;
    message: string;
    onDismiss: () => void;
    onPause: () => void;
    onResume: () => void;
    pauseOnHover: boolean;
    position:
      | "top"
      | "top-left"
      | "top-right"
      | "bottom"
      | "bottom-left"
      | "bottom-right";
    progressBar: boolean;
    sticky: boolean;
    theme: SnackbarTheme;
    timeout: number;
  };

  type SnackbarProviderProps = {
    animationTimeout?: number;
    children?: ReactNode;
    component?: ComponentType<SnackbarComponentProps>;
    dismissable?: boolean;
    pauseOnHover?: boolean;
    position?:
      | "top"
      | "top-left"
      | "top-right"
      | "bottom"
      | "bottom-left"
      | "bottom-right";
    progressBar?: boolean;
    sticky?: boolean;
    timeout?: number;
  };

  export function SnackbarProvider(
    props: SnackbarProviderProps
  ): ReactElement;

  export function wrapComponent<
    Props extends SnackbarInjectedProps
  >(
    component: ComponentType<Props>
  ): ComponentType<Omit<Props, keyof SnackbarInjectedProps>>;
}
