// #!/usr/bin/env babel-node
// -*- coding: utf-8 -*-
/** @module TextInput/eventHandlers */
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
    FocusEvent as ReactFocusEvent,
    KeyboardEvent as ReactKeyboardEvent,
    MouseEvent as ReactMouseEvent,
    ReactNode,
    SetStateAction,
    SyntheticEvent
} from 'react'
import type {GenericEvent} from 'react-generic-tools/type'

import type {NormalizedSelection, SelectionDefinition} from '../../type'

import type {MenuReference} from '../../implementations/type'

import type {InputComponentReference} from './lifecycle'
import type {
    DataTransformation,
    DefaultProperties,
    ModelState,
    Properties,
    Props,
    ValueState
} from './type'

import {equals, extend, isObject} from 'clientnode'

import {useCallback} from 'react'

import {
    formatValue,
    getValueFromSelection,
    normalizeSelection,
    parseValue,
    triggerCallbackIfExists
} from '../../helper'

import {determineValidationState, preventEnterKeyPropagation} from './helper'
import {getConsolidatedProperties} from './properties'
// endregion
/**
 * Component state, references and derived values handlers act on.
 * @property controlled - Whether the value is controlled from the outside.
 * @property currentSuggestionLabels - Labels of rendered suggestions.
 * @property defaultProperties - Component default properties.
 * @property inputReference - Reference of the rendered input component.
 * @property isSelection - Whether a select field is rendered.
 * @property menuReference - Reference of the rendered suggestion menu.
 * @property normalizedSelection - Normalized selection.
 * @property properties - Consolidated properties.
 * @property propertiesChangedIndicator - Changes whenever properties
 * changed to refresh memorized handlers.
 * @property representationControlled - Whether the representation is
 * controlled from the outside.
 * @property setEditorIsActive - Sets whether an advanced editor is active.
 * @property setIsSuggestionOpen - Sets whether suggestions are shown.
 * @property setSelection - Sets the current selection.
 * @property setShowDeclaration - Sets whether the declaration is shown.
 * @property setValueState - Sets value, representation and model state.
 * @property transformer - Data transformation to parse and format values
 * with.
 * @property useSuggestions - Whether suggestions are used.
 * @property wrapperReference - Reference of the wrapping dom node.
 */
export interface EventHandlerContext<Type = unknown> {
    controlled: boolean
    currentSuggestionLabels: Array<ReactNode | string>
    defaultProperties: DefaultProperties<Type>
    inputReference: InputComponentReference
    isSelection: boolean
    menuReference: MenuReference | null
    normalizedSelection: NormalizedSelection | null | undefined
    properties: Properties<Type>
    propertiesChangedIndicator: unknown
    representationControlled: boolean
    setEditorIsActive: Dispatch<SetStateAction<boolean>>
    setIsSuggestionOpen: Dispatch<SetStateAction<boolean>>
    setSelection: Dispatch<
        SetStateAction<AbortController | Properties['selection'] | undefined>
    >
    setShowDeclaration: Dispatch<SetStateAction<boolean>>
    setValueState: Dispatch<SetStateAction<ValueState<Type, ModelState>>>
    transformer: DataTransformation
    useSuggestions: boolean
    wrapperReference: HTMLDivElement | null
}
/**
 * Creates all (memorized) event handlers of the text input component.
 * NOTE: Handlers are refreshed whenever given properties changed.
 * @param context - Component state, references and derived values.
 * @returns Created event handlers.
 */
export const useEventHandlers = <Type = unknown>(
    context: EventHandlerContext<Type>
) => {
    const {
        controlled,
        currentSuggestionLabels,
        defaultProperties,
        inputReference,
        isSelection,
        menuReference,
        normalizedSelection,
        properties,
        propertiesChangedIndicator,
        representationControlled,
        setEditorIsActive,
        setIsSuggestionOpen,
        setSelection,
        setShowDeclaration,
        setValueState,
        transformer,
        useSuggestions,
        wrapperReference
    } = context

    /**
     * Triggered on blur events.
     * @param event - Event object.
     */
    const onBlur = useCallback(
        (event: ReactFocusEvent<HTMLDivElement>): void => {
            setValueState((
                oldValueState: ValueState<Type, ModelState>
            ): ValueState<Type, ModelState> => {
                if (
                    event.relatedTarget &&
                    wrapperReference?.contains(
                        event.relatedTarget
                    )
                )
                    return oldValueState

                setIsSuggestionOpen(false)

                let changed = false
                let stateChanged = false

                if (oldValueState.modelState.focused) {
                    properties.focused = false
                    changed = true
                    stateChanged = true
                }

                if (!oldValueState.modelState.visited) {
                    properties.visited = true
                    changed = true
                    stateChanged = true
                }

                if (!useSuggestions || properties.suggestSelection) {
                    const candidate: null | Type = getValueFromSelection<Type>(
                        properties.representation, normalizedSelection
                    )
                    if (candidate === null) {
                        properties.value = parseValue<Type>(
                            properties,
                            properties.value,
                            transformer,
                            properties.model.trim
                        )
                        properties.representation = formatValue<Type>(
                            properties, properties.value, transformer
                        )
                    } else
                        properties.value = candidate
                }

                if (
                    !equals(oldValueState.value, properties.value) ||
                    oldValueState.representation !== properties.representation
                )
                    changed = true

                if (changed)
                    onChange(event)

                if (!equals(oldValueState.value, properties.value))
                    triggerCallbackIfExists<Properties<Type>>(
                        properties,
                        'changeValue',
                        controlled,
                        properties.value,
                        event,
                        properties
                    )

                if (stateChanged)
                    triggerCallbackIfExists<Properties<Type>>(
                        properties,
                        'changeState',
                        controlled,
                        properties.model.state,
                        event,
                        properties
                    )

                triggerCallbackIfExists<Properties<Type>>(
                    properties, 'blur', controlled, event, properties
                )

                return changed ?
                    {
                        modelState: properties.model.state,
                        representation: properties.representation,
                        value: properties.value as null | Type
                    } as ValueState<Type, ModelState> :
                    oldValueState
            })
        },
        [propertiesChangedIndicator]
    )
    /**
     * Triggered on any change events. Consolidates properties object and
     * triggers given on change callbacks.
     * @param event - Potential event object.
     */
    const onChange = useCallback(
        (event: GenericEvent): void => {
            extend(
                true,
                properties,
                getConsolidatedProperties<Type>(
                    /*
                        Workaround since "Type" isn't identified as subset of
                        "RecursivePartial<Type>" yet.
                    */
                    properties as unknown as Props<Type>,
                    defaultProperties,
                    transformer,
                    controlled
                )
            )

            triggerCallbackIfExists<Properties<Type>>(
                properties, 'change', controlled, properties, event
            )
        },
        [propertiesChangedIndicator]
    )
    /**
     * Triggered when editor is active indicator should be changed.
     * @param event - Mouse event object.
     */
    const onChangeEditorIsActive = useCallback(
        (event: ReactMouseEvent) => {
            event.preventDefault()
            event.stopPropagation()

            setEditorIsActive((editorIsActive) => {
                properties.editorIsActive = !editorIsActive

                onChange(event)

                triggerCallbackIfExists<Properties<Type>>(
                    properties,
                    'changeEditorIsActive',
                    controlled,
                    properties.editorIsActive,
                    event,
                    properties
                )

                return properties.editorIsActive
            })
        },
        [propertiesChangedIndicator]
    )
    /**
     * Triggered when show declaration indicator should be changed.
     * @param event - Potential event object.
     */
    const onChangeShowDeclaration = useCallback(
        (event?: SyntheticEvent) => {
            setShowDeclaration((value: boolean): boolean => {
                properties.showDeclaration = !value

                onChange(event as unknown as GenericEvent)

                triggerCallbackIfExists<Properties<Type>>(
                    properties,
                    'changeShowDeclaration',
                    controlled,
                    properties.showDeclaration,
                    event,
                    properties
                )

                return properties.showDeclaration
            })
        },
        [propertiesChangedIndicator]
    )
    /**
     * Triggered when ever the value changes.
     * Takes a given value or determines it from given event object and
     * generates new value state (internal value, representation and validation
     * states). Derived event handler will be triggered when internal state has
     * been consolidated.
     * @param eventOrValue - Event object or new value.
     * @param selectedIndex - Indicates whether given event was triggered by a
     * selection.
     */
    const onChangeValue = useCallback(
        (
            eventOrValue: GenericEvent<Type> | Type, selectedIndex = -1
        ): void => {
            setIsSuggestionOpen(true)

            let event: GenericEvent
            if (isObject(eventOrValue)) {
                event = eventOrValue as unknown as GenericEvent
                const target: HTMLInputElement | null | undefined =
                    event.target as HTMLInputElement | null ||
                    event.detail as HTMLInputElement | null
                if (target)
                    properties.value = typeof target.value === 'undefined' ?
                        null as Type :
                        target.value as Type
                else
                    properties.value = eventOrValue
            } else
                properties.value = eventOrValue as Type

            /**
             * Updates the value state from current properties and triggers
             * change, validation, change value, change state and select
             * callbacks if needed.
             */
            const setHelper = (): void => {
                setValueState((
                    oldValueState: ValueState<Type, ModelState>
                ): ValueState<Type, ModelState> => {
                    if (
                        !representationControlled &&
                        oldValueState.representation ===
                        properties.representation &&
                        /*
                            NOTE: Unstable intermediate states have to be
                            synced of a suggestion creator was pending.
                        */
                        !properties.suggestionCreator &&
                        selectedIndex === -1
                    )
                        /*
                            NOTE: No representation update and no controlled
                            value or representation:

                                -> No value update
                                -> No state update
                                -> Nothing to trigger
                        */
                        return oldValueState

                    const valueState: ValueState<Type, ModelState> = {
                        ...oldValueState,
                        representation: properties.representation
                    }

                    if (
                        !controlled &&
                        equals(oldValueState.value, properties.value)
                    )
                        /*
                            NOTE: No value update and no controlled value:

                                -> No state update
                                -> Nothing to trigger
                        */
                        return valueState

                    valueState.value = properties.value as null | Type

                    let stateChanged = false

                    if (oldValueState.modelState.pristine) {
                        properties.dirty = true
                        properties.pristine = false
                        stateChanged = true
                    }

                    onChange(event)

                    if (determineValidationState<Type>(
                        properties,
                        oldValueState.modelState
                    ))
                        stateChanged = true

                    triggerCallbackIfExists<Properties<Type>>(
                        properties,
                        'changeValue',
                        controlled,
                        properties.value,
                        event,
                        properties
                    )

                    if (stateChanged && properties.model.state) {
                        valueState.modelState = properties.model.state

                        triggerCallbackIfExists<Properties<Type>>(
                            properties,
                            'changeState',
                            controlled,
                            properties.model.state,
                            event,
                            properties
                        )
                    }

                    if (isSelection || selectedIndex !== -1)
                        triggerCallbackIfExists<Properties<Type>>(
                            properties,
                            'select',
                            controlled,
                            event,
                            properties
                        )

                    return valueState
                })
            }

            const trim = !controlled && properties.model.trim

            properties.representation = selectedIndex !== -1 ?
                currentSuggestionLabels[selectedIndex] :
                typeof properties.value === 'string' ?
                    properties.value :
                    formatValue<Type>(properties, properties.value, transformer)

            if (!useSuggestions) {
                properties.value = parseValue<Type>(
                    properties,
                    properties.value,
                    transformer,
                    trim
                )

                setHelper()
            } else if (properties.suggestionCreator) {
                const abortController = new AbortController()

                /**
                 * Applies retrieved suggestions, derives the value from them
                 * and updates the state unless the request was aborted.
                 * @param results - Retrieved suggestions.
                 */
                const onResultsRetrieved = (
                    results?: SelectionDefinition
                ): void => {
                    if (abortController.signal.aborted)
                        return

                    /*
                        NOTE: A synchronous retrieved selection may have to
                        stop a pending (slower) asynchronous request.
                    */
                    setSelection((
                        oldSelection?: AbortController | Properties['selection']
                    ): Properties['selection'] | undefined => {
                        if (
                            oldSelection instanceof AbortController &&
                            !oldSelection.signal.aborted
                        )
                            oldSelection.abort()

                        return results
                    })

                    if (selectedIndex === -1) {
                        const result: Type = getValueFromSelection<Type>(
                            properties.representation,
                            normalizeSelection(results)
                        )

                        if (result !== null || properties.searchSelection)
                            properties.value = result
                        else
                            properties.value = parseValue<Type>(
                                properties,
                                properties.representation as unknown as Type,
                                transformer,
                                trim
                            )
                    }

                    setHelper()
                }

                /*
                    Trigger asynchronous suggestions retrieving and delayed
                    state consolidation.
                */
                const result: (
                    Properties['selection'] | Promise<Properties['selection']>
                    ) = properties.suggestionCreator({
                        abortController,
                        properties,
                        query: properties.representation as string
                    })

                if ((result as Promise<Properties['selection']> | null)?.then) {
                    setSelection((
                        oldSelection?: AbortController | Properties['selection']
                    ): AbortController => {
                        if (
                            oldSelection instanceof AbortController &&
                            !oldSelection.signal.aborted
                        )
                            oldSelection.abort()

                        return abortController
                    })
                    /*
                        NOTE: Immediate sync current representation to maintain
                        cursor state.
                    */
                    setValueState((
                        oldValueState: ValueState<Type, ModelState>
                    ): ValueState<Type, ModelState> => ({
                        ...oldValueState,
                        representation: properties.representation
                    }))

                    ;(result as Promise<Properties['selection']>).then(
                        onResultsRetrieved,
                        /*
                            NOTE: Avoid to through an exception when aborting
                            the request intentionally.
                        */
                        () => {
                            // Do nothing regardless of an error.
                        }
                    )
                } else
                    onResultsRetrieved(result as Properties['selection'])
            } else {
                if (selectedIndex === -1) {
                    /*
                        Map value from given selections and trigger state
                        consolidation.
                    */
                    const result: null | Type = getValueFromSelection<Type>(
                        properties.representation, normalizedSelection
                    )

                    if (result !== null || properties.searchSelection)
                        properties.value = result
                    else
                        properties.value = parseValue<Type>(
                            properties,
                            properties.representation as unknown as Type,
                            transformer,
                            trim
                        )
                }

                setHelper()
            }
        },
        [propertiesChangedIndicator]
    )
    /**
     * Triggered on click events.
     * @param event - Mouse event object.
     */
    const onClick = useCallback(
        (event: ReactMouseEvent) => {
            onSelectionChange(event)

            triggerCallbackIfExists<Properties<Type>>(
                properties, 'click', controlled, event, properties
            )

            onTouch(event)
        },
        [propertiesChangedIndicator]
    )
    /**
     * Triggered on focus events and opens suggestions.
     * @param event - Focus event object.
     */
    const triggerOnFocusAndOpenSuggestions = useCallback(
        (event: ReactFocusEvent) => {
            setIsSuggestionOpen(true)

            onFocus(event)
        },
        [propertiesChangedIndicator]
    )
    /**
     * Triggered on focus events.
     * @param event - Focus event object.
     */
    const onFocus = useCallback(
        (event: ReactFocusEvent) => {
            triggerCallbackIfExists<Properties<Type>>(
                properties, 'focus', controlled, event, properties
            )

            onTouch(event)
        },
        [propertiesChangedIndicator]
    )
    /**
     * Triggered on key down events.
     * @param event - Key up event object.
     */
    const onKeyDown = useCallback(
        (event: ReactKeyboardEvent): void => {
            if (
                !properties.disabled &&
                useSuggestions &&
                'ArrowDown' === event.code &&
                event.target === inputReference?.input
            )
                menuReference?.focusItem(0)

            /*
                NOTE: We do not want to forward keydown enter events coming
                from textareas.
            */
            if (
                isSelection ||
                properties.type === 'string' &&
                properties.editor !== 'plain'
            )
                preventEnterKeyPropagation(event)

            triggerCallbackIfExists<Properties<Type>>(
                properties, 'keyDown', controlled, event, properties
            )
        },
        [propertiesChangedIndicator]
    )
    /**
     * Triggered on key up events.
     * @param event - Key up event object.
     */
    const onKeyUp = useCallback(
        (event: ReactKeyboardEvent) => {
            // NOTE: Avoid breaking password-filler on non textarea fields!
            if (event.code) {
                onSelectionChange(event)

                triggerCallbackIfExists<Properties<Type>>(
                    properties, 'keyUp', controlled, event, properties
                )
            }
        },
        [propertiesChangedIndicator]
    )
    /**
     * Triggered on selection change events.
     * @param event - Event which triggered selection change.
     */
    const onSelectionChange = useCallback(
        (event: GenericEvent) => {
            triggerCallbackIfExists<Properties<Type>>(
                properties, 'selectionChange', controlled, event, properties
            )
        },
        [propertiesChangedIndicator]
    )
    /**
     * Triggers on start interacting with the input.
     * @param event - Event object which triggered interaction.
     */
    const onTouch = useCallback(
        (event: ReactFocusEvent | ReactMouseEvent): void => {
            setValueState((
                oldValueState: ValueState<Type, ModelState>
            ): ValueState<Type, ModelState> => {
                let changedState = false

                if (!oldValueState.modelState.focused) {
                    properties.focused = true
                    changedState = true
                }

                if (oldValueState.modelState.untouched) {
                    properties.touched = true
                    properties.untouched = false
                    changedState = true
                }

                let result: ValueState<Type, ModelState> = oldValueState

                if (changedState) {
                    onChange(event)

                    result = {
                        ...oldValueState,
                        modelState: properties.model.state as ModelState
                    }

                    triggerCallbackIfExists<Properties<Type>>(
                        properties,
                        'changeState',
                        controlled,
                        properties.model.state,
                        event,
                        properties
                    )
                }

                triggerCallbackIfExists<Properties<Type>>(
                    properties, 'touch', controlled, event, properties
                )

                return result
            })
        },
        [propertiesChangedIndicator]
    )

    return {
        onBlur,
        onChange,
        onChangeEditorIsActive,
        onChangeShowDeclaration,
        onChangeValue,
        onClick,
        triggerOnFocusAndOpenSuggestions,
        onFocus,
        onKeyDown,
        onKeyUp,
        onSelectionChange,
        onTouch
    }
}
