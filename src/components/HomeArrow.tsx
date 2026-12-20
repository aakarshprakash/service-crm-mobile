import { Pressable } from 'react-native';
import { router } from 'expo-router';
import { Icon } from './ui';
import { colors } from './theme';

/** A header's back arrow for a page with nothing to go back to: it opens Home. */
export function HomeArrow() {
  return (
    <Pressable onPress={() => router.dismissTo('/')} hitSlop={14} accessibilityRole="button" accessibilityLabel="Back to home" style={({ pressed }) => ({ marginRight: 12, opacity: pressed ? 0.5 : 1 })}>
      <Icon name="arrow-back" size={24} color={colors.heading} />
    </Pressable>
  );
}

/** For a visit that is closed: the buttons of the running visit must not stay in the header. */
export const closedVisitHeader = { headerTitleAlign: 'left', headerBackVisible: false, headerLeft: () => <HomeArrow />, headerRight: () => null } as const;
