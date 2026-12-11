import { useTheme } from "@/components/ThemeProvider";
import { Toaster as Sonner, toast } from "sonner";

type ToasterProps = React.ComponentProps<typeof Sonner>;

const Toaster = ({ ...props }: ToasterProps) => {
  const { theme } = useTheme();

  return (
    <Sonner
      theme={theme as ToasterProps["theme"]}
      className="toaster group !w-[min(356px,calc(100vw-1rem))] !max-w-[calc(100vw-1rem)]"
      position="top-center"
      duration={3500}
      closeButton
      toastOptions={{
        classNames: {
          toast:
            "group toast group-[.toaster]:w-full group-[.toaster]:bg-card group-[.toaster]:text-card-foreground group-[.toaster]:border-border group-[.toaster]:shadow-elevated group-[.toaster]:rounded-lg group-[.toaster]:p-4",
          closeButton:
            "group-[.toast]:h-7 group-[.toast]:w-7",
          description: "group-[.toast]:text-muted-foreground group-[.toast]:text-sm",
          actionButton:
            "group-[.toast]:bg-primary group-[.toast]:text-primary-foreground group-[.toast]:font-semibold group-[.toast]:rounded-md group-[.toast]:px-3.5 group-[.toast]:hover:bg-primary/90 transition-colors",
          cancelButton:
            "group-[.toast]:bg-secondary group-[.toast]:text-secondary-foreground group-[.toast]:font-medium group-[.toast]:rounded-md group-[.toast]:px-3.5 group-[.toast]:hover:bg-secondary/80 transition-colors",
        },
      }}
      {...props}
    />
  );
};

export { Toaster, toast };
