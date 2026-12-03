// #!/usr/bin/env babel-node
// -*- coding: utf-8 -*-
/** @module TextInput/render */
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
import type {
    Dispatch,
    KeyboardEvent as ReactKeyboardEvent,
    MouseEvent as ReactMouseEvent,
    ReactElement,
    ReactNode,
    SetStateAction,
    SyntheticEvent
} from 'react'
import type {GenericEvent} from 'react-generic-tools/type'
import type {
    TransitionChildren, TransitionProps
} from 'react-transition-group/Transition'

import type {NormalizedSelection} from '../../type'

import type {IconProperties} from '../../implementations/type'

import type {DataTransformation, NativeType, Properties} from './type'

import {equals, isFunction, mark} from 'clientnode'
import GenericAnimate from 'react-generic-animate'
import Dummy from 'react-generic-dummy'

import Error from '#implementations/Error'
import Icon from '#implementations/Icon'
import IconButton from '#implementations/IconButton'

import {formatValue, parseValue, renderMessage} from '../../helper'

import WrapTooltip from '../Wrapper/WrapTooltip'

import {
    CSS_CLASS_NAMES,
    lockAnimation,
    plusToXAnimation,
    suggestionMatches,
    UseAnimations
} from './helper'
// endregion
/**
 * Component state and callbacks icon presets act on.
 * @property controlled - Whether the value is controlled from the outside.
 * @property onChange - Triggers a general change.
 * @property onChangeValue - Applies a new value.
 * @property properties - Consolidated properties.
 * @property setHidden - Sets whether the value is hidden.
 * @property transformer - Data transformation to parse values with.
 */
export interface IconPresetContext<Type = unknown> {
    controlled: boolean
    onChange: (event: GenericEvent) => void
    onChangeValue: (eventOrValue: GenericEvent<Type> | Type) => void
    properties: Properties<Type>
    setHidden: Dispatch<SetStateAction<boolean | undefined>>
    transformer: DataTransformation
}
/**
 * Component state and callbacks help texts are rendered with.
 * @property id - Component identifier to derive element ids from.
 * @property onChangeEditorIsActive - Toggles the advanced editor.
 * @property onChangeShowDeclaration - Toggles the declaration.
 * @property properties - Consolidated properties.
 * @property transformer - Data transformation to format values with.
 */
export interface HelpTextContext<Type = unknown> {
    id: string
    onChangeEditorIsActive: (event: ReactMouseEvent) => void
    onChangeShowDeclaration: (event?: SyntheticEvent) => void
    properties: Properties<Type>
    transformer: DataTransformation
}
/**
 * Suggestions to render and their corresponding labels and values.
 * @property currentRenderableSuggestions - Elements to render.
 * @property currentSuggestionLabels - Labels of rendered suggestions.
 * @property currentSuggestionValues - Values of rendered suggestions.
 * @property useSuggestions - Whether suggestions are used at all.
 */
export interface Suggestions {
    currentRenderableSuggestions: Array<Array<ReactElement> | ReactElement>
    currentSuggestionLabels: Array<ReactNode | string>
    currentSuggestionValues: Array<unknown>
    useSuggestions: boolean
}
/**
 * Applies icon preset configurations.
 * @param options - Icon options to extend of known preset identified.
 * @param context - Component state and callbacks presets act on.
 * @returns Given potential extended icon configuration.
 */
export function applyIconPreset<Type = unknown>(
    options: Properties['leadingIcon'] | undefined,
    context: IconPresetContext<Type>
): Properties['leadingIcon'] | undefined {
    const {
        controlled, onChange, onChangeValue, properties, setHidden, transformer
    } = context

    if (options === 'clear_preset') {
        /**
         * Resets the value to its default on click or enter and space key
         * presses.
         * @param event - Triggering keyboard or mouse event.
         */
        const handler = (
            event: ReactKeyboardEvent | ReactMouseEvent
        ): void => {
            if (
                (event as ReactKeyboardEvent).code &&
                !['Enter', 'Space'].includes(
                    (event as ReactKeyboardEvent).code
                )
            )
                return

            event.preventDefault()
            event.stopPropagation()

            onChangeValue(parseValue<Type>(
                properties,
                properties.default,
                transformer,
                !controlled && properties.model.trim
            ))
        }

        const hide =
            equals(properties.value, properties.default) as boolean ||
            [null, undefined].includes(properties.value as null) &&
            [null, undefined].includes(properties.default as null)
        return {
            icon: <GenericAnimate in={!hide}>
                {(
                    UseAnimations &&
                    !(UseAnimations as Partial<typeof Dummy>).isDummy &&
                    plusToXAnimation
                ) ?
                    <UseAnimations
                        animation={plusToXAnimation}
                        active={Boolean(properties.value)}
                    /> :
                    <Icon icon="clear" />
                }
            </GenericAnimate>,

            componentProperties: {
                'aria-hidden': hide ? 'true' : 'false',
                'tab-index': hide ? -1 : 0
            },

            onClick: handler,
            onKeyDown: handler,

            strategy: 'component',
            tooltip: 'Clear input'
        }
    }

    if (options === 'password_preset') {
        /**
         * Toggles the hidden state on click or enter and space key
         * presses.
         * @param event - Triggering keyboard or mouse event.
         */
        const handler = (
            event: ReactKeyboardEvent | ReactMouseEvent
        ): void => {
            if (
                (event as ReactKeyboardEvent).code &&
                !['Enter', 'Space'].includes(
                    (event as ReactKeyboardEvent).code
                )
            )
                return

            event.preventDefault()
            event.stopPropagation()

            setHidden((value: boolean | undefined): boolean => {
                if (value === undefined)
                    value = properties.hidden
                properties.hidden = !value

                onChange(event)

                return properties.hidden
            })
        }

        return {
            icon: (
                UseAnimations &&
                !(UseAnimations as Partial<typeof Dummy>).isDummy &&
                lockAnimation
            ) ?
                <UseAnimations
                    animation={lockAnimation} active={!properties.hidden}
                /> :
                properties.hidden ? 'lock_open' : 'lock',

            onClick: handler,
            onKeyDown: handler,

            strategy: 'component',
            tooltip: `${(properties.hidden ? 'Show' : 'Hide')} password`
        }
    }

    if (options) {
        if (typeof options === 'string')
            options = {icon: options}

        if (!Object.prototype.hasOwnProperty.call(options, 'onClick')) {
            options.domNodeProperties = options.domNodeProperties ?? {}
            options.domNodeProperties['tab-index'] = -1
            options.domNodeProperties['aria-hidden'] = true
        }
    }

    return options
}
/**
 * Derives native input type from given input property configuration.
 * @param properties - Input configuration to derive native input type
 * from.
 * @param transformer - Data transformation providing native type names.
 * @param useSuggestions - Whether suggestions are used.
 * @returns Determined input type.
 */
export function determineNativeType<Type = unknown>(
    properties: Properties<Type>,
    transformer: DataTransformation,
    useSuggestions: boolean
): NativeType {
    return (
        properties.type === 'string' ?
            properties.hidden ?
                'password' :
                useSuggestions ?
                    'search' :
                    'text' :
            transformer[
                properties.type as keyof DataTransformation
            ]?.type ?? properties.type
    ) as NativeType
}
/**
 * Render help or error texts with current validation state color.
 * @param context - Component state and callbacks to render with.
 * @returns Determined renderable markup specification.
 */
export function renderHelpText<Type = unknown>(
    context: HelpTextContext<Type>
): ReactElement {
    const {
        id,
        onChangeEditorIsActive,
        onChangeShowDeclaration,
        properties,
        transformer
    } = context

    return <>
        <GenericAnimate
            in={
                properties.selectableEditor &&
                properties.type === 'string' &&
                properties.editor !== 'plain'
            }
        >
            <IconButton
                classNames={[
                    properties.editor.startsWith('code') ?
                        CSS_CLASS_NAMES.textInputCodeEditorButton :
                        CSS_CLASS_NAMES.textInputRichtextEditorButton
                ]}

                domNodeProperties={{
                    'aria-label': properties.editorIsActive ?
                        'plain' :
                        properties.editor.startsWith('code') ?
                            'code' :
                            'richtext'
                }}
                icon={
                    properties.editorIsActive ?
                        'subject' :
                        properties.editor.startsWith('code') ?
                            'code' :
                            'text_format'
                }
                onClick={onChangeEditorIsActive}
            />
        </GenericAnimate>
        <GenericAnimate in={Boolean(properties.declaration)}>
            <IconButton
                aria-expanded={properties.showDeclaration ? 'true' : 'false'}
                aria-label="declaration"

                value={properties.showDeclaration}

                icon="more_horiz"
                onIcon="more_vert"

                onChange={onChangeShowDeclaration}
            />
        </GenericAnimate>
        <GenericAnimate
            id={`${id}-declaration`} in={properties.showDeclaration}
        >
            {properties.declaration}
        </GenericAnimate>
        <GenericAnimate
            in={
                !properties.showDeclaration &&
                properties.invalid &&
                properties.showValidationState &&
                (properties.showInitialValidationState || properties.visited)
            }
        >
            <Error applyToChildren>
                <span id={`${id}-error-message`}>
                    {renderMessage(
                        properties.invalidMaximum &&
                        properties.maximumText ||
                        properties.invalidMaximumLength &&
                        properties.maximumLengthText ||
                        properties.invalidMinimum &&
                        properties.minimumText ||
                        properties.invalidMinimumLength &&
                        properties.minimumLengthText ||
                        properties.invalidInvertedPattern &&
                        properties.invertedPatternText ||
                        properties.invalidPattern &&
                        properties.patternText ||
                        properties.invalidRequired &&
                        properties.requiredText,
                        {
                            formatValue: (value: Type): string =>
                                formatValue<Type>(
                                    properties, value, transformer
                                ),
                            ...properties
                        }
                    )}
                </span>
            </Error>
        </GenericAnimate>
    </>
}
/**
 * Wraps given component with animation component if given condition holds.
 * @param content - Component or string to wrap.
 * @param propertiesOrInCondition - Animation properties or in condition
 * only.
 * @param doAnimationCondition - Show condition.
 * @returns Wrapped component.
 */
export const wrapAnimationConditionally = (
    content: TransitionChildren,
    propertiesOrInCondition: (
        boolean | Partial<TransitionProps<HTMLElement | undefined>>
    ) = {},
    doAnimationCondition = true
): ReactNode => {
    if (typeof propertiesOrInCondition === 'boolean')
        return (doAnimationCondition ?
            <GenericAnimate in={propertiesOrInCondition}>
                {content}
            </GenericAnimate> :
            propertiesOrInCondition ? content : ''
        ) as ReactNode

    return (doAnimationCondition ?
        <GenericAnimate {...propertiesOrInCondition}>
            {content}
        </GenericAnimate> :
        propertiesOrInCondition.in ? content : ''
    ) as ReactNode
}
/**
 * If given icon options has an additional tooltip configuration integrate
 * a wrapping tooltip component into given configuration and remove initial
 * tooltip configuration.
 * @param options - Icon configuration potential extended a tooltip
 * configuration.
 * @returns Resolved icon configuration.
 */
export const wrapIconWithTooltip = (
    options?: Properties['leadingIcon']
): IconProperties | undefined => {
    if (typeof options === 'object' && options.tooltip) {
        const tooltip: Properties['tooltip'] = options.tooltip
        options = {...options}
        delete options.tooltip
        const nestedOptions: IconProperties = {...options}
        options.strategy = 'component'

        options.icon = <WrapTooltip value={tooltip}>
            <Icon {...nestedOptions} />
        </WrapTooltip>
    }

    return options as IconProperties | undefined
}
/**
 * Determines suggestions to render from given selection labels and values
 * matching the current representation.
 * NOTE: Sets "suggestSelection" on given properties consistently when
 * suggestions are used.
 * @param properties - Consolidated properties.
 * @param normalizedSelection - Normalized selection.
 * @param suggestionLabels - Labels of all selectable values.
 * @param suggestionValues - All selectable values.
 * @returns Suggestions to render and their corresponding labels and values.
 */
export function determineSuggestions<Type = unknown>(
    properties: Properties<Type>,
    normalizedSelection: NormalizedSelection | null | undefined,
    suggestionLabels: Array<string>,
    suggestionValues: Array<unknown>
): Suggestions {
    const currentRenderableSuggestions: (
        Array<Array<ReactElement> | ReactElement>
    ) = []
    const currentSuggestionLabels: Array<ReactNode | string> = []
    const currentSuggestionValues: Array<unknown> = []
    const useSuggestions = Boolean(
        properties.suggestionCreator ||
        suggestionLabels.length &&
        (properties.searchSelection || properties.suggestSelection)
    )
    if (useSuggestions && suggestionLabels.length) {
        // NOTE: Create consistent property configuration.
        properties.suggestSelection = !properties.searchSelection

        let index = 0
        for (const suggestion of suggestionLabels) {
            if (isFunction(properties.children)) {
                const result: null | ReactElement = properties.children({
                    index,
                    normalizedSelection,
                    properties,
                    query: properties.representation as string,
                    suggestion,
                    value: suggestionValues[index] as Type
                })

                if (result) {
                    currentRenderableSuggestions.push(result)
                    currentSuggestionLabels.push(suggestion)
                    currentSuggestionValues.push(suggestionValues[index])
                }
            } else if (
                !properties.representation ||
                properties.suggestionCreator ||
                suggestionMatches(
                    suggestion, properties.representation as string
                )
            ) {
                const marked = (mark(
                    suggestion,
                    (
                        properties.representation as string | null
                    )?.split(' ') || '',
                    {
                        marker: (foundWord: string): Array<string> =>
                            /*
                                Just indicate a marked word by wrapping a
                                single element with an array.
                            */
                            [foundWord],
                        skipTagDelimitedParts: null
                    }
                ) as Array<[string] | string>)
                    .map((
                        item: string | [string], index: number
                    ): ReactElement =>
                        Array.isArray(item) ?
                            <span
                                className={
                                    CSS_CLASS_NAMES
                                        .textInputSuggestionsSuggestionMark
                                }
                                key={index}
                            >{item[0]}</span> :
                            <span key={index}>{item}</span>
                    )
                currentRenderableSuggestions.push(marked)
                currentSuggestionLabels.push(suggestion)
                currentSuggestionValues.push(suggestionValues[index])
            }

            index += 1
        }
    }

    return {
        currentRenderableSuggestions,
        currentSuggestionLabels,
        currentSuggestionValues,
        useSuggestions
    }
}
