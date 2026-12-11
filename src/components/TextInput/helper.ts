// #!/usr/bin/env babel-node
// -*- coding: utf-8 -*-
/** @module helper */
'use strict'
/* !
    region header
    [Project page](https://tsickert.com/react-material-input)

    Copyright Torben Sickert (info["~at~"]tsickert.com) 16.12.2012

    License
    -------

    This library written by Torben Sickert stands under a creative commons
    naming 4.0 international license.
    See https://creativecommons.org/licenses/by/4.0/deed.de
    endregion
*/
// region imports
import type {KeyboardEvent} from 'react'

import type {EditorOptions} from '@tiptap/core'

import type {
    DefaultProperties as DefaultBaseProperties, Properties as BaseProperties
} from '../../type'

import type {
    DefaultProperties as DefaultProperties,
    ModelState as ModelState,
    Properties
} from './type'

import Dummy from 'react-generic-dummy'
import ReactUseAnimations from 'react-useanimations'
import ReactUseAnimationsLockAnimation from 'react-useanimations/lib/lock'
import ReactUseAnimationsPlusToXAnimation from
    'react-useanimations/lib/plusToX'

import {
    determineValidationState as determineBaseValidationState,
    hashRegularExpression,
    usePropertiesChangedIndicator as useBasePropertiesChangedIndicator
} from '../../helper'
/*
"namedExport" version of css-loader:

import {
    textInputSuggestionsSuggestionClassName,
    textInputSuggestionsSuggestionMarkClassName,
    textInputClassName,
    textInputCustomClassName,
    textInputEditorLabelClassName,
    textInputSuggestionsClassName,
    textInputSuggestionsPendingClassName
} from './style.module.css'
 */
import cssClassNames from './style.module.css'
import {useMemorizedValue} from 'react-generic-tools'
// endregion
// region constants
declare const TARGET_TECHNOLOGY: string

export const IS_BROWSER = !(
    typeof TARGET_TECHNOLOGY !== 'undefined' && TARGET_TECHNOLOGY === 'node' ||
    typeof window === 'undefined'
)
export const UseAnimations: (
    null | typeof Dummy | typeof ReactUseAnimations | undefined
) = IS_BROWSER ?
    // NOTE: Optional modules may be missing in the browser.
    (
        ReactUseAnimations as
            unknown as
            null | undefined | {default?: null | typeof ReactUseAnimations}
    )?.default ?? ReactUseAnimations :
    null
export const lockAnimation: (
    null | typeof ReactUseAnimationsLockAnimation | undefined
) =
    IS_BROWSER ?
        (ReactUseAnimationsLockAnimation as
            unknown as
            null |
            undefined |
            {default?: null | typeof ReactUseAnimationsLockAnimation}
        )?.default ?? ReactUseAnimationsLockAnimation :
        null
export const plusToXAnimation: (
    null | typeof ReactUseAnimationsPlusToXAnimation | undefined
) =
    IS_BROWSER ?
        (ReactUseAnimationsPlusToXAnimation as
            unknown as
            null |
            undefined |
            {default?: null | typeof ReactUseAnimationsPlusToXAnimation}
        )?.default ?? ReactUseAnimationsPlusToXAnimation :
        null
// endregion
export const CSS_CLASS_NAMES = cssClassNames
// region code editor configuration
export const CODE_EDITOR_OPTIONS = {}
/// region rich text editor configuration
declare const UTC_BUILD_TIMESTAMP: number | undefined
// NOTE: Could be set via module bundler environment variables.
export const CURRENT_UTC_BUILD_TIMESTAMP =
    typeof UTC_BUILD_TIMESTAMP === 'undefined' ? 1 : UTC_BUILD_TIMESTAMP
export const TIPTAP_DEFAULT_OPTIONS: Partial<EditorOptions> = {
    injectCSS: true,
    enableContentCheck: true
}
/// endregion
// endregion
// region functions
export const DATE_TIME_TYPES = [
    'date', 'date-local', 'datetime', 'datetime-local', 'time', 'time-local'
] as const
/**
 * Converts given value into a number to compare against minimum and maximum.
 * Date and time values (iso strings, dates or seconds) are converted into
 * milliseconds.
 * @param value - Value to convert.
 * @param isDateTime - Indicates whether given value represents a date time.
 * @returns Comparable number or "null" if not comparable.
 */
export const toComparableNumber = (
    value: unknown, isDateTime: boolean
): null | number => {
    if (typeof value === 'number')
        return isNaN(value) ? null : isDateTime ? value * 1000 : value

    if (isDateTime) {
        if (value instanceof Date)
            return isNaN(value.getTime()) ? null : value.getTime()

        if (typeof value === 'string') {
            const time: number = Date.parse(value)

            return isNaN(time) ? null : time
        }
    }

    return null
}
/**
 * Determines whether given properties describe a date or time input.
 * @param properties - Component properties.
 * @returns Indicating boolean.
 */
const isDateTimeType = <T>(properties: DefaultProperties<T>): boolean =>
    (DATE_TIME_TYPES as ReadonlyArray<string>).includes(
        (properties.type || properties.model.type) as string
    )
/**
 * Derives validation state from provided properties and state.
 * @param properties - Current component properties.
 * @param currentState - Current component state.
 * @returns Boolean indicating whether component is in an aggregated valid or
 * invalid state.
 */
export const determineValidationState = <T>(
    properties: DefaultProperties<T>, currentState: Partial<ModelState>
): boolean => determineBaseValidationState<
    T, DefaultBaseProperties<T>, Partial<ModelState>
>(
    properties as DefaultBaseProperties<T>,
    currentState,
    {
        invalidMaximum: (): boolean => {
            const isDateTime: boolean = isDateTimeType(properties)
            const maximum = toComparableNumber(
                properties.model.maximum, isDateTime
            )
            const value = toComparableNumber(
                properties.model.value, isDateTime
            )

            return (
                maximum !== null &&
                value !== null &&
                // NOTE: Negative numeric maxima disable the check.
                (isDateTime || maximum >= 0) &&
                maximum < value
            )
        },
        invalidMinimum: (): boolean => {
            const isDateTime: boolean = isDateTimeType(properties)
            const minimum = toComparableNumber(
                properties.model.minimum, isDateTime
            )
            const value = toComparableNumber(
                properties.model.value, isDateTime
            )

            return minimum !== null && value !== null && value < minimum
        },

        invalidMaximumLength: (): boolean => (
            typeof properties.model.maximumLength === 'number' &&
            typeof properties.model.value === 'string' &&
            properties.model.maximumLength >= 0 &&
            properties.model.maximumLength < properties.model.value.length
        ),
        invalidMinimumLength: (): boolean => (
            typeof properties.model.minimumLength === 'number' &&
            typeof properties.model.value === 'string' &&
            properties.model.value.length < properties.model.minimumLength
        ),

        invalidInvertedPattern: (): boolean => (
            typeof properties.model.value === 'string' &&
            typeof properties.model.invertedPattern !== 'undefined' &&
            Boolean(properties.model.invertedPattern) &&
            ([] as Array<RegExp | string>)
                .concat(properties.model.invertedPattern)
                .some((expression: RegExp | string): boolean =>
                    (new RegExp(expression)).test(
                        properties.model.value as unknown as string
                    )
                )
        ),
        invalidPattern: (): boolean => (
            typeof properties.model.value === 'string' &&
            typeof properties.model.pattern !== 'undefined' &&
            Boolean(properties.model.pattern) &&
            ([] as Array<RegExp | string>)
                .concat(properties.model.pattern)
                .some((expression: RegExp | string): boolean =>
                    !(new RegExp(expression)).test(
                        properties.model.value as unknown as string
                    )
                )
        )
    }
)
/**
 * Avoid propagating the enter key event since this usually sends a form which
 * is not intended when working in a text field.
 * @param event - Keyboard event.
 */
export function preventEnterKeyPropagation(event: KeyboardEvent) {
    if (event.code === 'Enter')
        event.stopPropagation()
}
/**
 * Indicates whether a provided query is matching currently provided
 * suggestion.
 * @param suggestion - Candidate to match again.
 * @param query - Search query to check for matching.
 * @returns Boolean result whether provided suggestion matches given query or
 * not.
 */
export function suggestionMatches(
    suggestion: string, query?: null | string
): boolean {
    if (query) {
        suggestion = suggestion.toLowerCase()

        return query
            .replace(/  +/g, ' ')
            .toLowerCase()
            .split(' ')
            .every((part: string): boolean => suggestion.includes(part))
    }

    return false
}
/**
 * Creates an indicator object which changes its identity whenever a text input
 * specific or base property changes.
 * @param properties - Component properties to observe.
 * @returns Memorized object identity changing on property changes.
 */
export const usePropertiesChangedIndicator = <Type = unknown>(
    properties: Properties<Type>
) =>
        useMemorizedValue(
            {},

            useBasePropertiesChangedIndicator<Type>(
            properties as unknown as BaseProperties<Type>
            ),

            properties.pattern instanceof RegExp ?
                hashRegularExpression(properties.pattern) :
                properties.pattern,
            properties.invertedPattern instanceof RegExp ?
                hashRegularExpression(properties.invertedPattern) :
                properties.invertedPattern,

            properties.onChangeEditorIsActive,
            properties.onKeyDown,
            properties.onKeyUp,
            properties.onSelect,
            properties.onSelectionChange,
            properties.suggestionCreator
        )
// endregion
