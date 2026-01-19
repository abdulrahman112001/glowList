// File: App.tsx

// ── 1) TypeScript globalThis augmentation ────────────────────────────────
declare global {
  var RNFB_SILENCE_MODULAR_DEPRECATION_WARNINGS: boolean;
}

// ── 2) Silence RNFirebase deprecation warnings before any import ──────────
globalThis.RNFB_SILENCE_MODULAR_DEPRECATION_WARNINGS = true;

import React, { useCallback, useEffect, useState } from "react";
import {
  StyleSheet,
  Platform,
  LayoutChangeEvent,
  ViewStyle,
  LogBox,
  View,
} from "react-native";
import {
  SafeAreaProvider,
} from "react-native-safe-area-context";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { NavigationContainer, DefaultTheme } from "@react-navigation/native";
import * as Font from "expo-font";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import * as NavigationBar from "expo-navigation-bar";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import * as TaskManager from "expo-task-manager";
import type { TaskManagerTask } from "expo-task-manager";
import * as BackgroundTask from "expo-background-task";
import * as Updates from "expo-updates";
import Constants from "expo-constants";
import crashlytics from "@react-native-firebase/crashlytics";

import { fetchHomeData } from "./src/features/admin/utils/firebaseHelpers";
import { AuthProvider } from "./src/auth/context/AuthContext";
import { WishlistProvider } from "./src/contexts/WishlistContext";
import { RootNavigator } from "./src/common/navigation/MainNavigator";

// ─────────────────────────────────────────────────────────────────────────────
// 3) Suppress all warnings in production (but allow in development):
if (!__DEV__) {
  LogBox.ignoreAllLogs(true);
}

// 4) Helper to convert any thrown value into an Error
function toError(err: unknown): Error {
  return err instanceof Error
    ? err
    : new Error(typeof err === "string" ? err : JSON.stringify(err));
}

// ─── 5) Global JS error handler → report to Crashlytics ───────────────────
type ErrorHandlerCallback = (error: any, isFatal?: boolean) => void;
const globalErrorHandler: ErrorHandlerCallback = (err, isFatal = false) => {
  const error = toError(err);
  if (__DEV__) {
    console.error(`GlobalHandler—fatal=${isFatal}`, error);
  }
  crashlytics().recordError(error);

  if (isFatal) {
    setTimeout(() => {
      throw error;
    }, 1000);
  }
};
// @ts-ignore: ErrorUtils may not exist in all RN versions
;(ErrorUtils as any).setGlobalHandler(globalErrorHandler);

// ─── 6) Unhandled promise rejections → report non‐fatal to Crashlytics ────
const rejectionTracking = require("promise/setimmediate/rejection-tracking");
rejectionTracking.enable({
  allRejections: true,
  onUnhandled: (_id: number, err: unknown) => {
    const error = toError(err);
    if (__DEV__) {
      console.warn("UnhandledRejection", error);
    }
    crashlytics().recordError(error);
  },
});

// ─── 7) Background task names ─────────────────────────────────────────────
const UPDATE_TASK_NAME = "RUN_EXPO_UPDATE";
const REFRESH_HOME_TASK_NAME = "REFRESH_HOME_DATA";

// ─── 8) Define “check-for-OTA-update” background task ────────────────────
TaskManager.defineTask(UPDATE_TASK_NAME, async () => {
  try {
    const update = await Updates.checkForUpdateAsync();
    if (update.isAvailable) {
      await Updates.fetchUpdateAsync();
      await Updates.reloadAsync();
    }
    return BackgroundTask.BackgroundTaskResult.Success;
  } catch (e: unknown) {
    crashlytics().recordError(toError(e));
    return BackgroundTask.BackgroundTaskResult.Failed;
  }
});

// ─── 9) Define “refresh home data” background task ───────────────────────
TaskManager.defineTask(REFRESH_HOME_TASK_NAME, async () => {
  try {
    await fetchHomeData(); // warms cache
    return BackgroundTask.BackgroundTaskResult.Success;
  } catch (e: unknown) {
    crashlytics().recordError(toError(e));
    return BackgroundTask.BackgroundTaskResult.Failed;
  }
});

// ─── 10) Register background tasks if not already registered ───────────────
async function registerBackgroundTasks(): Promise<void> {
  if (Constants.appOwnership === "expo") {
    if (__DEV__) {
      console.warn("Background tasks require a standalone build.");
    }
    return;
  }
  try {
    const tasks: TaskManagerTask[] = await TaskManager.getRegisteredTasksAsync();
    const names = tasks.map((t) => t.taskName);

    if (!names.includes(UPDATE_TASK_NAME)) {
      await BackgroundTask.registerTaskAsync(UPDATE_TASK_NAME, {
        minimumInterval: 4 * 3600, // every 4 hours
      });
    }
    if (!names.includes(REFRESH_HOME_TASK_NAME)) {
      await BackgroundTask.registerTaskAsync(REFRESH_HOME_TASK_NAME, {
        minimumInterval: 24 * 3600, // every 24 hours
      });
    }
  } catch (e: unknown) {
    const error = toError(e);
    if (__DEV__) {
      console.error("Error registering background tasks:", error);
    }
    crashlytics().recordError(error);

    if (
      Platform.OS === "ios" &&
      /Background Task has not been configured/.test(error.message)
    ) {
      console.warn("Enable UIBackgroundModes.process in Info.plist");
    }
  }
}

// ─── 11) Prevent the splash screen from auto-hiding until we’re ready ──────
SplashScreen.preventAutoHideAsync().catch((err) => {
  if (__DEV__) {
    console.error("Error preventing auto‐hide splash:", err);
  }
  crashlytics().recordError(toError(err));
});

// ─── 12) Configure react-query client for production performance ───────────
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 10 * 60 * 1000, // 10 minutes
      gcTime: 30 * 60 * 1000, // 30 minutes
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

// ─── 13) Custom hook to preload fonts + initial home‐data ─────────────────
function useCachedResources(): boolean {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        await Promise.all([
          Font.loadAsync({
            "tt-reg": require("./assets/fonts/tt-regular.ttf"),
            "tt-medium": require("./assets/fonts/tt-medium.ttf"),
            "tt-demibold": require("./assets/fonts/tt-demibold.ttf"),
            "tt-bold": require("./assets/fonts/tt-bold.ttf"),
            "tt-thin": require("./assets/fonts/tt-thin.ttf"),
            "tt-xbold": require("./assets/fonts/tt-extraBold.ttf"),
            "urbanist-Extra-Bold": require("./assets/fonts/Urbanist-ExtraBold.ttf"),
            "urbanist-Black": require("./assets/fonts/Urbanist-Black.ttf"),
            "urbanist-Light": require("./assets/fonts/Urbanist-Light.ttf"),
            "urbanist-Regular": require("./assets/fonts/Urbanist-Regular.ttf"),
            urbanist: require("./assets/fonts/Urbanist.ttf"),
          }),
          fetchHomeData(),
        ]);
      } catch (e: unknown) {
        if (__DEV__) {
          console.error("Error loading resources:", e);
        }
        crashlytics().recordError(toError(e));
      } finally {
        setReady(true);
      }
    })();
  }, []);

  return ready;
}

// ─── 14) Main App component ───────────────────────────────────────────────
const App: React.FC = () => {
  const isReady = useCachedResources();

  // Hide splash when layout is ready
  const onLayoutRootView = useCallback(
    async (_event: LayoutChangeEvent) => {
      if (isReady) {
        try {
          await SplashScreen.hideAsync();
        } catch (e: unknown) {
          if (__DEV__) {
            console.error("Error hiding splash screen:", e);
          }
          crashlytics().recordError(toError(e));
        }
      }
    },
    [isReady]
  );

  // Register background tasks once ready
  useEffect(() => {
    if (isReady) {
      registerBackgroundTasks().catch((e) => {
        if (__DEV__) {
          console.error("Registration error:", e);
        }
        crashlytics().recordError(toError(e));
      });
    }
  }, [isReady]);

  if (!isReady) {
    return null;
  }

  const theme = {
    ...DefaultTheme,
    colors: { ...DefaultTheme.colors, background: "#ffffff" },
  };

  return (
    <SafeAreaProvider>
      <GestureHandlerRootView
        style={[styles.flex, { backgroundColor: "#ffffff" }]}
        onLayout={onLayoutRootView}
      >
        {/* No global SafeAreaView here — screens will manage their own insets */}
        <QueryClientProvider client={queryClient}>
          <AuthProvider>
            <WishlistProvider>
              <NavigationContainer theme={theme}>
                <RootNavigator />
              </NavigationContainer>
            </WishlistProvider>
          </AuthProvider>
        </QueryClientProvider>
      </GestureHandlerRootView>
    </SafeAreaProvider>
  );
};

export default App;

const styles = StyleSheet.create({
  flex: { flex: 1 } as ViewStyle,
});